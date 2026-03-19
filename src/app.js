require("dotenv").config();
const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/auth.routes");
const searchesRoutes = require("./routes/searches.routes");
const pricesRoutes = require("./routes/prices.routes");
const alertsRoutes = require("./routes/alerts.routes");

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (req, res) => res.json({ ok: true }));

app.use("/api/auth", authRoutes);
app.use("/api/searches", searchesRoutes);
app.use("/api/prices", pricesRoutes);
app.use("/api/alerts", alertsRoutes);

app.use((req, res) => res.status(404).json({ 
                    status: "error",
                     message: "Route not found", 
                     data: null 
                    }));

module.exports = app;