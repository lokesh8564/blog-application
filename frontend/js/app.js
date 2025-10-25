const API_URL = 'http://localhost:5000/api';
let currentUser = null;

// Check authentication
window.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('token');
    const user = localStorage.getItem('user');
    
    if (!token || !user) {
        window.location.href = 'index.html';
        return;
    }
    
    currentUser = JSON.parse(user);
    initializeApp();
});

function initializeApp() {
    // Display user info
    document.getElementById('userName').textContent = currentUser.name;
    document.getElementById('userUsername').textContent = `@${currentUser.username}`;
    document.getElementById('userInitials').textContent = currentUser.name.charAt(0).toUpperCase();
    
    // Load posts
    loadPosts();
    
    // Setup event listeners
    setupEventListeners();
}

function setupEventListeners() {
    // Create post
    document.getElementById('createPostForm').addEventListener('submit', createPost);
    
    // Logout
    document.getElementById('logoutBtn').addEventListener('click', (e) => {
        e.preventDefault();
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = 'index.html';
    });
}

async function createPost(e) {
    e.preventDefault();
    
    const content = document.getElementById('postContent').value.trim();
    if (!content) return;
    
    const token = localStorage.getItem('token');
    
    try {
        const response = await fetch(`${API_URL}/posts`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ content })
        });
        
        if (response.ok) {
            document.getElementById('postContent').value = '';
            loadPosts();
        }
    } catch (error) {
        console.error('Error creating post:', error);
    }
}

async function loadPosts() {
    const token = localStorage.getItem('token');
    
    try {
        const response = await fetch(`${API_URL}/posts`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const posts = await response.json();
        displayPosts(posts);
    } catch (error) {
        console.error('Error loading posts:', error);
    }
}

function displayPosts(posts) {
    const container = document.getElementById('postsContainer');
    
    if (posts.length === 0) {
        container.innerHTML = '<div class="card"><div class="card-body text-center text-muted">No posts yet. Be the first to post!</div></div>';
        return;
    }
    
    container.innerHTML = posts.map(post => `
        <div class="card post-card shadow-sm mb-3">
            <div class="card-body">
                <div class="d-flex align-items-center mb-3">
                    <div class="post-avatar me-3">
                        ${post.author_name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                        <h6 class="mb-0">${post.author_name}</h6>
                        <small class="text-muted">@${post.author_username}</small>
                    </div>
                </div>
                <p class="card-text">${post.content}</p>
                <div class="d-flex justify-content-between align-items-center">
                    <button class="btn btn-sm btn-outline-danger like-btn ${post.user_liked ? 'liked' : ''}" 
                            onclick="toggleLike(${post.id}, this)">
                        ❤️ ${post.likes_count}
                    </button>
                    <small class="text-muted">${formatDate(post.created_at)}</small>
                </div>
            </div>
        </div>
    `).join('');
}

async function toggleLike(postId, button) {
    const token = localStorage.getItem('token');
    
    try {
        const response = await fetch(`${API_URL}/posts/${postId}/like`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.ok) {
            loadPosts();
        }
    } catch (error) {
        console.error('Error toggling like:', error);
    }
}

function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now - date;
    
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    
    return date.toLocaleDateString();
}