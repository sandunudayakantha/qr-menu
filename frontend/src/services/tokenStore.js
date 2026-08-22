/**
 * In-memory Access Token Store
 * Stores the accessToken in module-level memory — never in localStorage.
 * This prevents XSS attacks from reading the token via JavaScript.
 * The refreshToken is handled separately via httpOnly cookie.
 */

let _accessToken = null;

export const setAccessToken = (token) => {
  _accessToken = token;
};

export const getAccessToken = () => _accessToken;

export const clearAccessToken = () => {
  _accessToken = null;
};
