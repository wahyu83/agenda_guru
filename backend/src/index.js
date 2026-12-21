require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));

// Static: melayani file upload (logo sekolah)
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// Import routes
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const guruRoutes = require('./routes/guru');
const piketRoutes = require('./routes/piket');
const izinRoutes = require('./routes/izin');
const bkRoutes = require('./routes/bk');
const absensiHarianRoutes = require('./routes/absensiHarian');
const pushRoutes = require('./routes/push');
const skKbmRoutes = require('./modules/sk-kbm');
const { startReminderScheduler } = require('./services/reminder');

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/guru', guruRoutes);
app.use('/api/piket', piketRoutes);
app.use('/api/izin', izinRoutes);
app.use('/api/bk', bkRoutes);
app.use('/api/absensi-harian', absensiHarianRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/sk-kbm', skKbmRoutes);

app.get('/', (req, res) => {
  res.send('Agenda guru SMKN 1 Arahan API is running');

});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  startReminderScheduler();
});
