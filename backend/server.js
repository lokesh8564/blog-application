const express = require('express');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
require('dotenv').config();

const db = require('./database');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'your_secret_key';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..')));

// Authentication middleware
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ message: 'Access denied. No token provided.' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ message: 'Invalid or expired token' });
        }
        req.user = user;
        next();
    });
}

// ==================== AUTH ROUTES ====================

// Register
app.post('/api/auth/register', async (req, res) => {
    try {
        const { name, username, email, password } = req.body;

        // Validation
        if (!name || !username || !email || !password) {
            return res.status(400).json({ message: 'All fields are required' });
        }

        // Check if user exists
        const existingUser = db.prepare('SELECT * FROM users WHERE email = ? OR username = ?').get(email, username);
        if (existingUser) {
            return res.status(400).json({ message: 'User already exists with this email or username' });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Insert user
        const result = db.prepare('INSERT INTO users (name, username, email, password) VALUES (?, ?, ?, ?)').run(name, username, email, hashedPassword);

        res.status(201).json({ 
            message: 'User registered successfully',
            userId: result.lastInsertRowid 
        });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ message: 'Server error during registration' });
    }
});

// Login
app.post('/api/auth/login', async (req, res) => {
    try {
        const { identifier, password } = req.body;

        if (!identifier || !password) {
            return res.status(400).json({ message: 'Email/username and password are required' });
        }

        // Find user by email or username
        const user = db.prepare('SELECT * FROM users WHERE email = ? OR username = ?').get(identifier, identifier);

        if (!user) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        // Verify password
        const isValidPassword = await bcrypt.compare(password, user.password);
        if (!isValidPassword) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        // Generate JWT token
        const token = jwt.sign(
            { id: user.id, username: user.username, email: user.email },
            JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.json({
            token,
            user: {
                id: user.id,
                name: user.name,
                username: user.username,
                email: user.email
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Server error during login' });
    }
});

// ==================== POST ROUTES ====================

// Create post
app.post('/api/posts', authenticateToken, (req, res) => {
    try {
        const { content } = req.body;
        const userId = req.user.id;

        if (!content || content.trim() === '') {
            return res.status(400).json({ message: 'Post content is required' });
        }

        const result = db.prepare('INSERT INTO posts (user_id, content) VALUES (?, ?)').run(userId, content);

        res.status(201).json({ 
            message: 'Post created successfully',
            postId: result.lastInsertRowid 
        });
    } catch (error) {
        console.error('Create post error:', error);
        res.status(500).json({ message: 'Server error creating post' });
    }
});

// Get all posts (with likes info)
app.get('/api/posts', authenticateToken, (req, res) => {
    try {
        const userId = req.user.id;

        const posts = db.prepare(`
            SELECT 
                p.id,
                p.content,
                p.created_at,
                u.name as author_name,
                u.username as author_username,
                COUNT(DISTINCT l.id) as likes_count,
                CASE WHEN ul.id IS NOT NULL THEN 1 ELSE 0 END as user_liked
            FROM posts p
            JOIN users u ON p.user_id = u.id
            LEFT JOIN likes l ON p.id = l.post_id
            LEFT JOIN likes ul ON p.id = ul.post_id AND ul.user_id = ?
            GROUP BY p.id
            ORDER BY p.created_at DESC
        `).all(userId);

        res.json(posts);
    } catch (error) {
        console.error('Get posts error:', error);
        res.status(500).json({ message: 'Server error fetching posts' });
    }
});

// Get user's posts
app.get('/api/posts/user/:userId', authenticateToken, (req, res) => {
    try {
        const { userId } = req.params;
        const currentUserId = req.user.id;

        const posts = db.prepare(`
            SELECT 
                p.id,
                p.content,
                p.created_at,
                u.name as author_name,
                u.username as author_username,
                COUNT(DISTINCT l.id) as likes_count,
                CASE WHEN ul.id IS NOT NULL THEN 1 ELSE 0 END as user_liked
            FROM posts p
            JOIN users u ON p.user_id = u.id
            LEFT JOIN likes l ON p.id = l.post_id
            LEFT JOIN likes ul ON p.id = ul.post_id AND ul.user_id = ?
            WHERE p.user_id = ?
            GROUP BY p.id
            ORDER BY p.created_at DESC
        `).all(currentUserId, userId);

        res.json(posts);
    } catch (error) {
        console.error('Get user posts error:', error);
        res.status(500).json({ message: 'Server error fetching user posts' });
    }
});

// Delete post
app.delete('/api/posts/:id', authenticateToken, (req, res) => {
    try {
        const postId = req.params.id;
        const userId = req.user.id;

        // Check if post belongs to user
        const post = db.prepare('SELECT * FROM posts WHERE id = ? AND user_id = ?').get(postId, userId);
        if (!post) {
            return res.status(404).json({ message: 'Post not found or unauthorized' });
        }

        // Delete likes first
        db.prepare('DELETE FROM likes WHERE post_id = ?').run(postId);
        
        // Delete post
        db.prepare('DELETE FROM posts WHERE id = ?').run(postId);

        res.json({ message: 'Post deleted successfully' });
    } catch (error) {
        console.error('Delete post error:', error);
        res.status(500).json({ message: 'Server error deleting post' });
    }
});

// ==================== LIKE ROUTES ====================

// Toggle like
app.post('/api/posts/:id/like', authenticateToken, (req, res) => {
    try {
        const postId = req.params.id;
        const userId = req.user.id;

        // Check if post exists
        const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId);
        if (!post) {
            return res.status(404).json({ message: 'Post not found' });
        }

        // Check if already liked
        const existingLike = db.prepare('SELECT * FROM likes WHERE user_id = ? AND post_id = ?').get(userId, postId);

        if (existingLike) {
            // Unlike
            db.prepare('DELETE FROM likes WHERE user_id = ? AND post_id = ?').run(userId, postId);
            res.json({ message: 'Post unliked', liked: false });
        } else {
            // Like
            db.prepare('INSERT INTO likes (user_id, post_id) VALUES (?, ?)').run(userId, postId);
            res.json({ message: 'Post liked', liked: true });
        }
    } catch (error) {
        console.error('Toggle like error:', error);
        res.status(500).json({ message: 'Server error toggling like' });
    }
});

// ==================== STORY ROUTES ====================

// Create story
app.post('/api/stories', authenticateToken, (req, res) => {
    try {
        const { content } = req.body;
        const userId = req.user.id;

        if (!content || content.trim() === '') {
            return res.status(400).json({ message: 'Story content is required' });
        }

        const result = db.prepare('INSERT INTO stories (user_id, content) VALUES (?, ?)').run(userId, content);

        res.status(201).json({ 
            message: 'Story created successfully',
            storyId: result.lastInsertRowid 
        });
    } catch (error) {
        console.error('Create story error:', error);
        res.status(500).json({ message: 'Server error creating story' });
    }
});

// Get all active stories
app.get('/api/stories', authenticateToken, (req, res) => {
    try {
        const stories = db.prepare(`
            SELECT 
                s.id,
                s.content,
                s.created_at,
                s.expires_at,
                u.name as author_name,
                u.username as author_username
            FROM stories s
            JOIN users u ON s.user_id = u.id
            WHERE s.expires_at > datetime('now')
            ORDER BY s.created_at DESC
        `).all();

        res.json(stories);
    } catch (error) {
        console.error('Get stories error:', error);
        res.status(500).json({ message: 'Server error fetching stories' });
    }
});

// ==================== USER ROUTES ====================

// Get user profile
app.get('/api/users/:userId', authenticateToken, (req, res) => {
    try {
        const { userId } = req.params;

        const user = db.prepare('SELECT id, name, username, email, created_at FROM users WHERE id = ?').get(userId);
        
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        // Get post count
        const postCount = db.prepare('SELECT COUNT(*) as count FROM posts WHERE user_id = ?').get(userId);
        
        // Get total likes received
        const likesCount = db.prepare(`
            SELECT COUNT(*) as count 
            FROM likes l 
            JOIN posts p ON l.post_id = p.id 
            WHERE p.user_id = ?
        `).get(userId);

        res.json({
            ...user,
            postsCount: postCount.count,
            likesCount: likesCount.count
        });
    } catch (error) {
        console.error('Get user error:', error);
        res.status(500).json({ message: 'Server error fetching user' });
    }
});

// ==================== START SERVER ====================

app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`📝 Blogger API is ready!`);
});