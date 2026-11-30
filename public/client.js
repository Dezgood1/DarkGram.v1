const socket = io();
const loginScreen = document.getElementById('login-screen');
const chatScreen = document.getElementById('chat-screen');
const usernameInput = document.getElementById('username');
const loginBtn = document.getElementById('login-btn');
const messageInput = document.getElementById('message');
const sendBtn = document.getElementById('send-btn');
const messagesDiv = document.getElementById('messages');

let username = '';

loginBtn.addEventListener('click', () => {
  username = usernameInput.value.trim();
  if (username) {
    loginScreen.style.display = 'none';
    chatScreen.style.display = 'block';
    messageInput.focus();
  }
});

messageInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') sendMessage();
});

sendBtn.addEventListener('click', sendMessage);

function sendMessage() {
  const msg = messageInput.value.trim();
  if (!msg) return;
  socket.emit('chat message', { username, text: msg });
  messageInput.value = '';
}

socket.on('chat message', (data) => {
  const div = document.createElement('div');
  div.className = 'msg';
  div.textContent = `${data.username}: ${data.text}`;
  messagesDiv.appendChild(div);
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
});
