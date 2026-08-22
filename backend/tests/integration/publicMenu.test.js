const request = require('supertest');
const app = require('../../src/app');
const QRCodeModel = require('../../src/models/QRCode');
const Restaurant = require('../../src/models/Restaurant');
const Branch = require('../../src/models/Branch');
const Menu = require('../../src/models/Menu');
const mongoose = require('mongoose');

describe('Public Menu Integration Tests', () => {
  let testRestaurant, testBranch, testMenu, testQR;

  beforeEach(async () => {
    // Clean up
    await QRCodeModel.deleteMany({});
    await Restaurant.deleteMany({});
    await Branch.deleteMany({});
    await Menu.deleteMany({});

    // Setup Test Data
    const dummyOwnerId = new mongoose.Types.ObjectId();
    testRestaurant = await Restaurant.create({
      name: 'Test Restaurant',
      owner: dummyOwnerId,
      maxBranches: 1,
      status: 'ACTIVE'
    });

    testBranch = await Branch.create({
      restaurant: testRestaurant._id,
      name: 'Main Branch',
      address: '123 Main St',
      phone: '1234567890',
      status: 'ACTIVE'
    });

    testMenu = await Menu.create({
      restaurant: testRestaurant._id,
      branch: testBranch._id,
      name: 'Main Menu',
      status: 'ACTIVE'
    });

    testQR = await QRCodeModel.create({
      restaurant: testRestaurant._id,
      branch: testBranch._id,
      menu: testMenu._id,
      token: 'valid-qr-token',
      isActive: true,
      qrImageUrl: 'http://test.com/qr.png'
    });
  });

  describe('GET /api/public/menu/:token', () => {
    it('should fetch the public menu successfully with a valid token', async () => {
      const res = await request(app)
        .get(`/api/public/menu/${testQR.token}`)
        .set('X-Forwarded-For', '192.168.0.1');

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.restaurant.name).toBe('Test Restaurant');
      expect(res.body.data.menu.name).toBe('Main Menu');
    });

    it('should block IP after 10 invalid token attempts (Brute-Force Protection)', async () => {
      const testIp = '192.168.0.2';
      // 10 failed attempts with fake token
      for (let i = 0; i < 10; i++) {
        await request(app)
          .get('/api/public/menu/fake-token-xyz')
          .set('X-Forwarded-For', testIp);
      }

      // 11th attempt should return 429 Too Many Requests
      const res = await request(app)
        .get('/api/public/menu/fake-token-xyz')
        .set('X-Forwarded-For', testIp);

      expect(res.statusCode).toBe(429);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Too many invalid QR code attempts');
    });

    it('should return 403 if the restaurant is suspended', async () => {
      testRestaurant.status = 'SUSPENDED';
      await testRestaurant.save();

      const res = await request(app)
        .get(`/api/public/menu/${testQR.token}`)
        .set('X-Forwarded-For', '192.168.0.3');
      expect(res.statusCode).toBe(403);
      expect(res.body.message).toContain('restaurant service is currently unavailable');
    });
  });
});
