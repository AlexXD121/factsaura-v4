// Posts Service - handles post-related business logic
const Post = require('../models/Post');
const aiService = require('../services/aiService');
const MutationDetectionService = require('../services/mutationDetectionService');
const config = require('../config');

class PostsService {
  constructor() {
    this.mutationService = new MutationDetectionService();
  }

  /**
   * Get all posts with pagination and filtering
   * @param {Object} options - Query options
   * @param {number} options.page - Page number
   * @param {number} options.limit - Posts per page
   * @param {string} options.sortBy - Sort field
   * @param {string} options.sortOrder - Sort order (asc/desc)
   * @param {string} options.urgencyLevel - Filter by urgency level
   * @param {string} options.location - Filter by location
   * @param {boolean} options.isMisinformation - Filter by misinformation flag
   * @returns {Promise<Object>} Posts with pagination metadata
   */
  async getAllPosts(options = {}) {
    try {
      const {
        page = 1,
        limit = 20,
        sortBy = 'created_at',
        sortOrder = 'desc',
        urgencyLevel,
        location,
        isMisinformation
      } = options;

      // Validate pagination parameters
      const pageNum = Math.max(1, parseInt(page, 10));
      const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));
      const offset = (pageNum - 1) * limitNum;

      // Validate sort parameters
      const validSortFields = ['created_at', 'updated_at', 'upvotes', 'downvotes', 'confidence_score', 'urgency_level'];
      const validSortOrders = ['asc', 'desc'];
      
      const validatedSortBy = validSortFields.includes(sortBy) ? sortBy : 'created_at';
      const validatedSortOrder = validSortOrders.includes(sortOrder) ? sortOrder : 'desc';

      // Validate filter parameters
      const validUrgencyLevels = ['critical', 'high', 'medium'];
      const urgencyFilter = validUrgencyLevels.includes(urgencyLevel) ? urgencyLevel : null;
      
      const locationFilter = location || null;
      
      let misinformationFilter = null;
      if (isMisinformation === 'true') misinformationFilter = true;
      if (isMisinformation === 'false') misinformationFilter = false;

      // Fetch posts using the Post model
      const posts = await Post.getFeed({
        limit: limitNum,
        offset,
        urgency_level: urgencyFilter,
        location: locationFilter,
        is_misinformation: misinformationFilter,
        sort_by: validatedSortBy,
        sort_order: validatedSortOrder
      });

      // Calculate pagination metadata
      const hasMore = posts.length === limitNum;
      const nextPage = hasMore ? pageNum + 1 : null;
      const prevPage = pageNum > 1 ? pageNum - 1 : null;

      return {
        success: true,
        data: {
          posts: posts.map(post => post.toJSON()),
          pagination: {
            current_page: pageNum,
            per_page: limitNum,
            has_more: hasMore,
            next_page: nextPage,
            prev_page: prevPage,
            total_returned: posts.length
          },
          filters: {
            urgency_level: urgencyFilter,
            location: locationFilter,
            is_misinformation: misinformationFilter,
            sort_by: validatedSortBy,
            sort_order: validatedSortOrder
          }
        }
      };

    } catch (error) {
      // Handle specific error types
      if (error.message.includes('invalid input syntax') || 
          error.message.includes('column') ||
          error.message.includes('relation')) {
        throw new Error('Invalid query parameters');
      }

      throw error;
    }
  }

  /**
   * Create a new post with AI analysis
   * @param {Object} postData - Post data
   * @param {string} postData.title - Post title
   * @param {string} postData.content - Post content
   * @param {string} postData.content_type - Content type
   * @param {string} postData.source_url - Optional source URL
   * @param {string} postData.author_id - Author ID
   * @returns {Promise<Object>} Created post with AI analysis
   */
  async createPost(postData) {
    try {
      // Input validation
      const { title, content, content_type = 'text', source_url, author_id } = postData;
      
      if (!title || !content) {
        throw new Error('Title and content are required');
      }

      if (title.length > 200) {
        throw new Error('Title must be 200 characters or less');
      }

      if (content.length > 10000) {
        throw new Error('Content must be 10,000 characters or less');
      }

      // Perform AI analysis on the content
      const aiAnalysis = await aiService.analyzeContentBasic(content, {
        include_crisis_context: true,
        include_reasoning: true
      });

      // Perform mutation detection analysis
      const mutationAnalysis = await this.mutationService.detectMutation(content, {
        source: 'web',
        user_id: author_id,
        timestamp: new Date().toISOString(),
        ai_confidence: aiAnalysis.confidence_score
      });

      // Extract crisis context from AI analysis
      const crisisContext = aiAnalysis.crisis_context || {};
      
      // Prepare post data with AI analysis results and mutation detection
      const postDataWithAnalysis = {
        title: title.trim(),
        content: content.trim(),
        content_type,
        source_url: source_url || null,
        post_type: 'user_submitted',
        author_id,
        
        // Crisis context fields
        urgency_level: crisisContext.urgency_level || 'medium',
        location_relevance: 'global',
        harm_category: crisisContext.harm_category || 'general',
        crisis_keywords: crisisContext.crisis_keywords_found || [],
        
        // AI analysis fields
        ai_analysis: {
          ...aiAnalysis,
          mutation_analysis: mutationAnalysis
        },
        confidence_score: aiAnalysis.confidence_score || 0,
        is_misinformation: aiAnalysis.is_misinformation || false,
        analysis_explanation: aiAnalysis.explanation,
        reasoning_steps: aiAnalysis.reasoning_steps || [],
        sources_checked: aiAnalysis.sources_checked || [],
        uncertainty_flags: aiAnalysis.uncertainty_flags || [],
        analysis_timestamp: new Date().toISOString(),
        
        // Default engagement values
        upvotes: 0,
        downvotes: 0,
        comments_count: 0,
        expert_verifications: 0,
        community_trust_score: 0.5,
        
        // Publication status
        is_published: true,
        is_flagged: false,
        is_verified: false
      };

      // Create post in database
      const newPost = await Post.create(postDataWithAnalysis);
      
      return {
        success: true,
        message: 'Post created successfully with AI analysis and mutation detection',
        data: {
          post: newPost.toJSON(),
          ai_analysis: {
            confidence_score: aiAnalysis.confidence_score,
            is_misinformation: aiAnalysis.is_misinformation,
            explanation: aiAnalysis.explanation,
            reasoning_steps: aiAnalysis.reasoning_steps,
            crisis_context: crisisContext,
            processing_time_ms: aiAnalysis.processing_time_ms,
            analysis_quality: aiAnalysis.analysis_quality
          },
          mutation_analysis: {
            is_mutation: mutationAnalysis.is_mutation,
            mutation_type: mutationAnalysis.mutation_type,
            family_id: mutationAnalysis.family_id,
            generation: mutationAnalysis.generation,
            confidence: mutationAnalysis.confidence,
            analysis: mutationAnalysis.analysis
          }
        }
      };

    } catch (error) {
      // Handle specific error types
      if (error.message.includes('Content is required') || 
          error.message.includes('Title') || 
          error.message.includes('characters')) {
        throw new Error(error.message);
      }

      if (error.message.includes('AI analysis') || 
          error.message.includes('Circuit breaker') ||
          error.message.includes('timeout')) {
        const aiError = new Error('AI analysis service temporarily unavailable');
        aiError.code = 'AI_SERVICE_ERROR';
        aiError.retry_after = 30;
        throw aiError;
      }

      if (error.code === '23505') { // PostgreSQL unique violation
        const duplicateError = new Error('A similar post already exists');
        duplicateError.code = 'DUPLICATE_POST';
        throw duplicateError;
      }

      throw error;
    }
  }

  /**
   * Get a specific post by ID
   * @param {string} postId - Post ID
   * @returns {Promise<Object>} Post data
   */
  async getPostById(postId) {
    try {
      if (!postId) {
        throw new Error('Post ID is required');
      }

      const post = await Post.findById(postId);
      
      if (!post) {
        throw new Error('Post not found');
      }

      return {
        success: true,
        data: {
          post: post.toJSON()
        }
      };
    } catch (error) {
      throw error;
    }
  }

  /**
   * Vote on a post
   * @param {string} postId - Post ID
   * @param {string} userId - User ID
   * @param {string} voteType - 'upvote' or 'downvote'
   * @returns {Promise<Object>} Updated vote counts
   */
  async voteOnPost(postId, userId, voteType) {
    try {
      if (!postId || !userId || !voteType) {
        throw new Error('Post ID, user ID, and vote type are required');
      }

      if (!['upvote', 'downvote'].includes(voteType)) {
        throw new Error('Invalid vote type. Must be "upvote" or "downvote"');
      }

      // TODO: Implement voting logic when authentication is added
      throw new Error('Voting functionality will be implemented in Task 3.1');
    } catch (error) {
      throw error;
    }
  }

  /**
   * Get comments for a post
   * @param {string} postId - Post ID
   * @returns {Promise<Array>} Comments array
   */
  async getPostComments(postId) {
    try {
      if (!postId) {
        throw new Error('Post ID is required');
      }

      // TODO: Implement comments logic when database schema is updated
      throw new Error('Comments functionality will be implemented in later tasks');
    } catch (error) {
      throw error;
    }
  }
}

module.exports = new PostsService();