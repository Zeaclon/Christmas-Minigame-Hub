// Shared socket entry point. Individual screens create their own Socket.IO connection.
window.createChristmasSocket = () => io();