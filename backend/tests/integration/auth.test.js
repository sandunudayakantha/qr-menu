const request = require('supertest');
const app = require('../../src/app');
const User = require('../../src/models/User');

describe('Auth Integration Tests', () => {
  const testUser = {
    name: 'Test Owner',
    email: 'testowner@test.com',
    password: 'password123',
    role: 'RESTAURANT_OWNER'
  };

  beforeEach(async () => {
    // Clean up and create a fresh user before each test
    await User.deleteMany({});
    const user = new User(testUser);
    await user.save(); // pre-save hook handles hashing
  });

  describe('POST /api/auth/login', () => {
    it('should login successfully with valid credentials and return httpOnly cookie', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: testUser.email, password: 'password123' });

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toBeDefined();
      
      // Verify httpOnly cookie is set
      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      expect(cookies.some(c => c.includes('refreshToken='))).toBe(true);
      expect(cookies.some(c => c.includes('HttpOnly'))).toBe(true);
    });

    it('should fail with invalid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: testUser.email, password: 'wrongpassword' });

      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Invalid credentials');
    });

    it('should lock account after 5 consecutive failed attempts', async () => {
      // 5 failed attempts
      for (let i = 0; i < 5; i++) {
        await request(app)
          .post('/api/auth/login')
          .send({ email: testUser.email, password: 'wrongpassword' });
      }

      // 6th attempt should return 423 Locked
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: testUser.email, password: 'wrongpassword' });

      expect(res.statusCode).toBe(423);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Account temporarily locked');
    });
  });

  describe('POST /api/auth/refresh-token', () => {
    it('should return a new access token using valid refresh cookie', async () => {
      // 1. Login to get cookie
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: testUser.email, password: 'password123' });
      
      const cookies = loginRes.headers['set-cookie'];

      // 2. Request refresh using the cookie
      const refreshRes = await request(app)
        .post('/api/auth/refresh-token')
        .set('Cookie', cookies)
        .send();

      expect(refreshRes.statusCode).toBe(200);
      expect(refreshRes.body.success).toBe(true);
      expect(refreshRes.body.data.accessToken).toBeDefined();
    });
  });
});
