// Posts Controller - handles post-related operations
const postsService = require('../services/postsService');
const config = require('../config');

const getPosts = async (req, res) => {
  try {
    // Extract query parameters with defaults
    const {
      page = 1,
      limit = 20,
      sort_by = 'created_at',
      sort_order = 'desc',
      urgency_level,
      location,
      is_misinformation
    } = req.query;

    // Call posts service
    const result = await postsService.getAllPosts({
      page,
      limit,
      sortBy: sort_by,
      sortOrder: sort_order,
      urgencyLevel: urgency_level,
      location,
      isMisinformation: is_misinformation
    });

    res.status(200).json(result);

  } catch (error) {
    console.error('❌ Error fetching posts:', error);
    
    // Handle specific error types
    if (error.message.includes('Invalid query parameters')) {
      return res.status(400).json({
        error: {
          code: 'INVALID_QUERY',
          message: 'Invalid query parameters',
          details: config.nodeEnv === 'development' ? error.message : undefined
        }
      });
    }

    // Generic server error
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to fetch posts',
        details: config.nodeEnv === 'development' ? error.message : undefined
      }
    });
  }
};

const createPost = async (req, res) => {
  try {
    // Get user ID from auth (for now, use system user)
    // TODO: Implement proper authentication in later tasks
    let author_id = req.user?.id;
    
    // If no authenticated user, use system user for testing
    if (!author_id) {
      // Get system user ID from database
      const { supabaseAdmin } = require('../config/supabase');
      const { data: systemUser, error: userError } = await supabaseAdmin
        .from('users')
        .select('id')
        .eq('username', 'system')
        .single();
      
      if (userError || !systemUser) {
        console.error('❌ Failed to get system user:', userError?.message);
        return res.status(500).json({
          error: {
            code: 'SYSTEM_ERROR',
            message: 'System user not found. Please run setup scripts.'
          }
        });
      }
      
      author_id = systemUser.id;
    }

    // Add author_id to request body
    req.body.author_id = author_id;

    // Call posts service
    const result = await postsService.createPost(req.body);
    
    res.status(201).json(result);

  } catch (error) {
    console.error('❌ Error creating post:', error);
    
    // Handle specific error types
    if (error.message.includes('Title and content are required') || 
        error.message.includes('Title must be') || 
        error.message.includes('Content must be')) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: error.message
        }
      });
    }

    if (error.code === 'AI_SERVICE_ERROR') {
      return res.status(503).json({
        error: {
          code: 'AI_SERVICE_ERROR',
          message: error.message,
          retry_after: error.retry_after
        }
      });
    }

    if (error.code === 'DUPLICATE_POST') {
      return res.status(409).json({
        error: {
          code: 'DUPLICATE_POST',
          message: error.message
        }
      });
    }

    // Generic server error
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to create post',
        details: config.nodeEnv === 'development' ? error.message : undefined
      }
    });
  }
};

const getPostById = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Call posts service
    const result = await postsService.getPostById(id);
    
    res.status(200).json(result);

  } catch (error) {
    console.error('❌ Error fetching post:', error);
    
    if (error.message.includes('Post not found')) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Post not found'
        }
      });
    }

    if (error.message.includes('Post ID is required')) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Post ID is required'
        }
      });
    }

    // Generic server error
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to fetch post',
        details: config.nodeEnv === 'development' ? error.message : undefined
      }
    });
  }
};

const voteOnPost = async (req, res) => {
  try {
    const { id } = req.params;
    const { voteType } = req.body;
    const userId = req.user?.id;

    // For now, return not implemented
    // TODO: Implement proper voting when authentication is added
    res.status(501).json({
      error: {
        code: 'NOT_IMPLEMENTED',
        message: 'Voting functionality will be implemented in Task 3.1'
      }
    });
  } catch (error) {
    console.error('❌ Error voting on post:', error);
    
    // Generic server error
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to process vote',
        details: config.nodeEnv === 'development' ? error.message : undefined
      }
    });
  }
};

const getPostComments = async (req, res) => {
  try {
    const { id } = req.params;
    
    // For now, return not implemented
    // TODO: Implement proper comments when database schema is updated
    res.status(501).json({
      error: {
        code: 'NOT_IMPLEMENTED',
        message: 'Comments functionality will be implemented in later tasks'
      }
    });
  } catch (error) {
    console.error('❌ Error fetching post comments:', error);
    
    // Generic server error
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to fetch comments',
        details: config.nodeEnv === 'development' ? error.message : undefined
      }
    });
  }
};

module.exports = {
  getPosts,
  createPost,
  getPostById,
  voteOnPost,
  getPostComments
};