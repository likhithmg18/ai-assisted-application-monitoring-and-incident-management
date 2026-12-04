
import axios from "axios";

// =====================================
// AXIOS CONFIGURATION
// =====================================

// Create a reusable connection to FastAPI
const api = axios.create({
  baseURL: "http://127.0.0.1:8000",
  headers: {
    "Content-Type": "application/json",
  },
});


// =====================================
// JWT AUTHENTICATION INTERCEPTOR
// =====================================

// Automatically attach JWT token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});


// =====================================
// USER LOGIN API
// =====================================

export const loginUser = async (username, password) => {

  // OAuth2PasswordRequestForm expects form data
  const formData = new URLSearchParams();

  formData.append("username", username);
  formData.append("password", password);

  // Send login request to FastAPI
  const response = await api.post("/login", formData, {
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
  });

  // Store JWT token after successful login
  localStorage.setItem(
    "access_token",
    response.data.access_token
  );

  return response.data;
};


// =====================================
// GET LOGGED-IN USER PROFILE
// =====================================

export const getMyProfile = async () => {

  // JWT token is automatically attached by Axios
  const response = await api.get("/users/me");

  return response.data;
};


// =====================================
// GET ALL INCIDENTS API
// =====================================

export const getIncidents = async () => {
  const response = await api.get("/incidents");
  return response.data;
};


// =====================================
// CREATE INCIDENT API
// =====================================

export const createIncident = async (incidentData) => {
  const response = await api.post("/incidents", incidentData);
  return response.data;
};


// =====================================
// UPDATE INCIDENT API
// =====================================

export const updateIncident = async (incidentId, incidentData) => {
  const response = await api.put(
    `/incidents/${incidentId}`,
    incidentData
  );

  return response.data;
};


// =====================================
// DELETE INCIDENT API
// =====================================

export const deleteIncident = async (incidentId) => {
  const response = await api.delete(
    `/incidents/${incidentId}`
  );

  return response.data;
};


// =====================================
// USER LOGOUT
// =====================================

export const logoutUser = () => {
  localStorage.removeItem("access_token");
};


// =====================================
// EXPORT AXIOS INSTANCE
// =====================================

export default api;
