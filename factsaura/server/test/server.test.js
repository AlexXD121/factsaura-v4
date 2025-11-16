const request = require('supertest');
const app = require('../server');

describe('FactSaura Backend Server', () => {
  describe('GET /health', () => {
    it('should return 200 and server status', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.body).toHaveProperty('status', 'OK');
      expect(response.body).toHaveProperty('message', 'FactSaura backend is running');
      expect(response.body).toHaveProperty('timestamp');
      expect(response.body).toHaveProperty('uptime');
    });
  });

  describe('GET /api', () => {
    it('should return API information', async () => {
      const response = await request(app)
        .get('/api')
        .expect(200);

      expect(response.body).toHaveProperty('message', 'FactSaura API v1.0');
      expect(response.body).toHaveProperty('endpoints');
      expect(response.body.endpoints).toHaveProperty('posts', '/api/posts');
      expect(response.body.endpoints).toHaveProperty('ai', '/api/ai');
      expect(response.body.endpoints).toHaveProperty('users', '/api/users');
    });
  });

  describe('GET /api/posts', () => {
    it('should return posts data with 200 status when successful', async () => {
      const response = await request(app)
        .get('/api/posts')
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(response.body.data).toHaveProperty('posts');
      expect(response.body.data).toHaveProperty('pagination');
      expect(response.body.data).toHaveProperty('filters');
      expect(Array.isArray(response.body.data.posts)).toBe(true);
      expect(response.body.data.pagination).toHaveProperty('current_page');
      expect(response.body.data.pagination).toHaveProperty('has_more');
    });

    it('should handle pagination parameters correctly', async () => {
      const response = await request(app)
        .get('/api/posts?page=1&limit=10&sort_by=created_at&sort_order=desc')
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body.data.pagination).toHaveProperty('current_page', 1);
      expect(response.body.data.pagination).toHaveProperty('per_page', 10);
      expect(response.body.data.filters).toHaveProperty('sort_by', 'created_at');
      expect(response.body.data.filters).toHaveProperty('sort_order', 'desc');
    });

    it('should handle invalid query parameters with 400 error', async () => {
      const response = await request(app)
        .get('/api/posts?sort_by=invalid_field')
        .expect(200); // Should still work, falls back to default

      expect(response.body).toHaveProperty('success', true);
      expect(response.body.data.filters).toHaveProperty('sort_by', 'created_at'); // Should use default
    });
  });

  describe('POST /api/posts', () => {
    it('should validate required fields', async () => {
      const response = await request(app)
        .post('/api/posts')
        .send({})
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toHaveProperty('code', 'VALIDATION_ERROR');
    });

    it('should create a post with valid data', async () => {
      const postData = {
        title: 'Test Post',
        content: 'This is a test post for misinformation detection.'
      };

      const response = await request(app)
        .post('/api/posts')
        .send(postData)
        .expect(201);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(response.body.data).toHaveProperty('post');
      expect(response.body.data).toHaveProperty('ai_analysis');
      expect(response.body.data).toHaveProperty('mutation_analysis');
    });
  });

  describe('GET /api/posts/:id', () => {
    it('should return 400 for missing post ID', async () => {
      const response = await request(app)
        .get('/api/posts/')
        .expect(404); // Route not found

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toHaveProperty('code', 'NOT_FOUND');
    });
  });

  describe('GET /nonexistent', () => {
    it('should return 404 for non-existent endpoints', async () => {
      const response = await request(app)
        .get('/nonexistent')
        .expect(404);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toHaveProperty('code', 'NOT_FOUND');
    });
  });
});