import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import user_routes from './routes/user_routes.js';
import peminjaman_routes from './routes/peminjaman_routes.js';
import disposisi_routes from './routes/disposisi_routes.js';
import kak_routes from './routes/kak_routes.js';
import messageRoutes from './routes/message_routes.js';
import path from 'path';

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(messageRoutes);

// Sajikan folder 'public' sebagai static sehingga file (disposisi dan KAK) dapat diakses secara publik
app.use(express.static('public'));

app.use('/users', user_routes);
app.use('/peminjaman', peminjaman_routes);
app.use('/disposisi', disposisi_routes);
app.use('/kak', kak_routes);
app.use('/admin/messages', messageRoutes);

app.get('/', (req, res) => {
    res.sendFile(path.join(process.cwd(), 'src', 'dashboard', 'admin.html'));
  });  

export default app;
