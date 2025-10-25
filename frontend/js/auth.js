const API_URL = 'http://localhost:5000/api';

// Check if user is already logged in
window.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('token');
    if (token && (window.location.pathname.includes('index.html') || window.location.pathname === '/')) {
        window.location.href = 'home.html';
    }
});

// Register Form
const registerForm = document.getElementById('registerForm');
if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const name = document.getElementById('registerName').value.trim();
        const username = document.getElementById('registerUsername').value.trim();
        const email = document.getElementById('registerEmail').value.trim();
        const password = document.getElementById('registerPassword').value;
        const confirmPassword = document.getElementById('registerConfirmPassword').value;
        
        const errorDiv = document.getElementById('registerError');
        const successDiv = document.getElementById('registerSuccess');
        const spinner = document.getElementById('registerSpinner');
        const buttonText = document.getElementById('registerText');
        
        // Validation
        if (password !== confirmPassword) {
            showMessage(errorDiv, 'Passwords do not match!');
            return;
        }
        
        if (password.length < 6) {
            showMessage(errorDiv, 'Password must be at least 6 characters!');
            return;
        }
        
        // Show loading
        spinner.classList.remove('d-none');
        buttonText.textContent = 'Creating Account...';
        
        try {
            const response = await fetch(`${API_URL}/auth/register`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ name, username, email, password })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                showMessage(successDiv, 'Registration successful! Redirecting to login...');
                registerForm.reset();
                setTimeout(() => {
                    window.location.href = 'index.html';
                }, 2000);
            } else {
                showMessage(errorDiv, data.message || 'Registration failed!');
            }
        } catch (error) {
            showMessage(errorDiv, 'Network error. Please try again!');
        } finally {
            spinner.classList.add('d-none');
            buttonText.textContent = 'Create Account';
        }
    });
}

// Login Form
const loginForm = document.getElementById('loginForm');
if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const identifier = document.getElementById('loginIdentifier').value.trim();
        const password = document.getElementById('loginPassword').value;
        
        const errorDiv = document.getElementById('loginError');
        const successDiv = document.getElementById('loginSuccess');
        const spinner = document.getElementById('loginSpinner');
        const buttonText = document.getElementById('loginText');
        
        // Show loading
        spinner.classList.remove('d-none');
        buttonText.textContent = 'Logging in...';
        
        try {
            const response = await fetch(`${API_URL}/auth/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ identifier, password })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data.user));
                showMessage(successDiv, 'Login successful! Redirecting...');
                setTimeout(() => {
                    window.location.href = 'home.html';
                }, 1000);
            } else {
                showMessage(errorDiv, data.message || 'Login failed!');
            }
        } catch (error) {
            showMessage(errorDiv, 'Network error. Please try again!');
        } finally {
            spinner.classList.add('d-none');
            buttonText.textContent = 'Login';
        }
    });
}

function showMessage(element, message) {
    element.textContent = message;
    element.classList.remove('d-none');
    setTimeout(() => {
        element.classList.add('d-none');
    }, 5000);
}