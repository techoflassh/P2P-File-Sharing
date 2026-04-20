import path from 'path';
import express from 'express';
import http from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { Server as SocketIOServer } from 'socket.io';
import { generateReadableId } from './utils/generateId.js';

dotenv.config();
const PORT = process.env.PORT || 4000;

const app = express();
app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/session', (_req, res) => {
  const roomId = generateReadableId(10);
  res.json({ roomId });
});

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: process.env.CLIENT_ORIGIN || '*',
    methods: ['GET', 'POST']
  }
});

io.on('connection', (socket) => {
  // Basic room join/leave and relay for signaling messages
  socket.on('join-room', (roomId) => {
    socket.join(roomId);
    socket.to(roomId).emit('peer-joined', { peerId: socket.id });
  });

  socket.on('leave-room', (roomId) => {
    socket.leave(roomId);
    socket.to(roomId).emit('peer-left', { peerId: socket.id });
  });

  socket.on('signal', ({ roomId, data, targetId }) => {
    if (targetId) {
      socket.to(targetId).emit('signal', { from: socket.id, data });
    } else if (roomId) {
      socket.to(roomId).emit('signal', { from: socket.id, data });
    }
  });

  socket.on('disconnect', () => {
    // Handled implicitly by rooms; clients can react to 'peer-left' on their side
  });
});

// Serve client in production
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientDist = path.resolve(process.cwd(), 'dist');

if (process.env.NODE_ENV === 'production') {
  console.log('Serving static files from:', clientDist);
  
  // Serve static files
  app.use(express.static(clientDist));
  
  // Handle SPA routing - serve index.html for all other routes
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  }, (error, req, res, next) => {
    if (error) {
      console.error('Error serving static file:', error);
      res.status(500).send('Internal Server Error');
    }
  });
}

httpServer.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Server listening on http://localhost:${PORT}`);
});


