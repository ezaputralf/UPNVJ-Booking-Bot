// src/utils/axiosConfig.js

import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

// Base URL API backend
const API_BASE_URL = process.env.API_BASE_URL || "http://localhost:3000";

// Buat instance axios supaya konsisten dipakai di seluruh project
const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
});

export default axiosInstance;