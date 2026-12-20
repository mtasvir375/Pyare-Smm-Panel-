/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import axios from "axios";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import Courses from "./pages/Courses";
import Dashboard from "./pages/Dashboard";
import Profile from "./pages/Profile";
import Admin from "./pages/Admin";
import Login from "./pages/Login";
import LandingPage from "./pages/LandingPage";
import SeoDirectory from "./pages/SeoDirectory";
import { auth } from "@/lib/firebase";

import { getApiBaseUrl, STABLE_CLOUD_RUN_BACKEND } from "./lib/apiConfig";

export { STABLE_CLOUD_RUN_BACKEND };

export const CLOUD_RUN_BACKENDS = [
  STABLE_CLOUD_RUN_BACKEND
];

// Global setup for axios base URL and request/response interceptors
if (typeof window !== "undefined") {
  axios.defaults.baseURL = getApiBaseUrl();
}

axios.interceptors.request.use(
  async (config) => {
    if (typeof window !== "undefined") {
      const baseUrl = getApiBaseUrl();
      // If on a custom domain and requesting a relative /api route, dynamically route to live Cloud Run backend
      if (baseUrl && config.url && !config.url.startsWith("http://") && !config.url.startsWith("https://")) {
        const cleanEndpoint = config.url.startsWith("/") ? config.url : `/${config.url}`;
        config.url = `${baseUrl}${cleanEndpoint}`;
      }

      if (auth.currentUser && !config.headers?.Authorization) {
        try {
          const token = await auth.currentUser.getIdToken();
          if (token) {
            config.headers.Authorization = `Bearer ${token}`;
          }
        } catch (e) {}
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

axios.interceptors.response.use(
  (response) => {
    // If an HTML SPA page is returned instead of JSON for an API endpoint, treat as error
    if (typeof response.data === "string" && response.data.includes("<!DOCTYPE")) {
      return Promise.reject(new Error("Received HTML instead of JSON from API endpoint"));
    }
    return response;
  },
  (error) => Promise.reject(error)
);

export default function App() {
  useEffect(() => {
    const baseUrl = getApiBaseUrl();
    axios.defaults.baseURL = baseUrl;
    console.log(`[API] Base URL initialized to: ${baseUrl} (Host: ${window.location.hostname})`);
  }, []);

  return (
    <Router>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Courses />} />
          <Route path="courses" element={<Courses />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="profile" element={<Profile />} />
          <Route path="admin" element={<Admin />} />
          <Route path="login" element={<Login />} />
          <Route path="services" element={<SeoDirectory />} />
          <Route path="p/:slug" element={<LandingPage />} />
        </Route>
      </Routes>
    </Router>
  );
}



