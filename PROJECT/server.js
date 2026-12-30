
const path = require("path");
require("dotenv").config({
    path: path.join(__dirname, ".env")
});

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const fs = require("fs");

console.log("ENV FILE:", fs.existsSync(path.join(__dirname, ".env")));
console.log("MONGODB URI LOADED:", !!process.env.MONGODB_URI);

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// USER SCHEMA
const userSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    followedExams: [{ type: mongoose.Schema.Types.ObjectId, ref: "Exam" }]
}, { timestamps: true });

// EXAM SCHEMA
const examSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true },
    category: { type: String, default: "Other" },
    examDate: { type: Date, required: true },
    description: { type: String, default: "" },
    officialUrl: { type: String, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    isSample: { type: Boolean, default: false }
}, { timestamps: true });

const User = mongoose.model("User", userSchema);
const Exam = mongoose.model("Exam", examSchema);

// AUTHENTICATION MIDDLEWARE
function optionalAuth(req, res, next) {
    const header = req.headers.authorization;

    if (header && header.startsWith("Bearer ")) {
        try {
            req.user = jwt.verify(header.split(" ")[1], process.env.JWT_SECRET);
        } catch (error) {}
    }

    next();
}

function auth(req, res, next) {
    const header = req.headers.authorization;

    if (!header || !header.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Please log in first." });
    }

    try {
        req.user = jwt.verify(header.split(" ")[1], process.env.JWT_SECRET);
        next();
    } catch (error) {
        return res.status(401).json({ message: "Session expired. Please log in again." });
    }
}

function makeToken(user) {
    return jwt.sign(
        { id: user._id, email: user.email },
        process.env.JWT_SECRET,
        { expiresIn: "7d" }
    );
}

// REGISTER
app.post("/api/auth/register", async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ message: "All fields are required." });
        }

        if (password.length < 6) {
            return res.status(400).json({ message: "Password must be at least 6 characters." });
        }

        const exists = await User.findOne({ email: email.toLowerCase() });

        if (exists) {
            return res.status(409).json({ message: "Email is already registered." });
        }

        const hashed = await bcrypt.hash(password, 10);
        const user = await User.create({ name, email, password: hashed });

        res.status(201).json({
            message: "Account created successfully.",
            token: makeToken(user),
            user: {
                id: user._id,
                name: user.name,
                email: user.email
            }
        });
    } catch (error) {
        console.error("Register error:", error.message);
        res.status(500).json({ message: "Could not create account." });
    }
});

// LOGIN
app.post("/api/auth/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({
            email: (email || "").toLowerCase()
        });

        if (!user || !(await bcrypt.compare(password || "", user.password))) {
            return res.status(401).json({ message: "Incorrect email or password." });
        }

        res.json({
            message: "Login successful.",
            token: makeToken(user),
            user: {
                id: user._id,
                name: user.name,
                email: user.email
            }
        });
    } catch (error) {
        console.error("Login error:", error.message);
        res.status(500).json({ message: "Login failed." });
    }
});

// GET ALL EXAMS
app.get("/api/exams", optionalAuth, async (req, res) => {
    try {
        const exams = await Exam.find({
            $or: [
                { isSample: true },
                { createdBy: null },
                ...(req.user ? [{ createdBy: req.user.id }] : [])
            ]
        }).sort({ examDate: 1 });

        res.json(exams);
    } catch (error) {
        console.error("Get exams error:", error.message);
        res.status(500).json({ message: "Could not load exams." });
    }
});

// CREATE EXAM
app.post("/api/exams", auth, async (req, res) => {
    try {
        const { title, category, examDate, description, officialUrl } = req.body;

        if (!title || !examDate) {
            return res.status(400).json({ message: "Title and exam date are required." });
        }

        const exam = await Exam.create({
            title,
            category,
            examDate,
            description,
            officialUrl,
            createdBy: req.user.id,
            isSample: false
        });

        res.status(201).json(exam);
    } catch (error) {
        console.error("Create exam error:", error.message);
        res.status(400).json({ message: "Invalid exam details." });
    }
});

// UPDATE EXAM
app.put("/api/exams/:id", auth, async (req, res) => {
    try {
        const allowed = ["title", "category", "examDate", "description", "officialUrl"];
        const updates = {};

        allowed.forEach(key => {
            if (req.body[key] !== undefined) {
                updates[key] = req.body[key];
            }
        });

        const exam = await Exam.findOneAndUpdate(
            {
                _id: req.params.id,
                createdBy: req.user.id,
                isSample: false
            },
            updates,
            { new: true, runValidators: true }
        );

        if (!exam) {
            return res.status(404).json({
                message: "Exam not found or you cannot edit it."
            });
        }

        res.json(exam);
    } catch (error) {
        console.error("Update exam error:", error.message);
        res.status(400).json({ message: "Could not update exam." });
    }
});

// DELETE EXAM
app.delete("/api/exams/:id", auth, async (req, res) => {
    try {
        const exam = await Exam.findOneAndDelete({
            _id: req.params.id,
            createdBy: req.user.id,
            isSample: false
        });

        if (!exam) {
            return res.status(404).json({
                message: "Exam not found or you cannot delete it."
            });
        }

        await User.updateMany(
            {},
            { $pull: { followedExams: exam._id } }
        );

        res.json({ message: "Exam deleted." });
    } catch (error) {
        console.error("Delete exam error:", error.message);
        res.status(400).json({ message: "Could not delete exam." });
    }
});

// FOLLOW EXAM
app.post("/api/exams/:id/follow", auth, async (req, res) => {
    try {
        const exam = await Exam.findById(req.params.id);

        if (!exam) {
            return res.status(404).json({ message: "Exam not found." });
        }

        await User.findByIdAndUpdate(
            req.user.id,
            { $addToSet: { followedExams: exam._id } }
        );

        res.json({ message: "Exam added to your upcoming dates." });
    } catch (error) {
        console.error("Follow error:", error.message);
        res.status(400).json({ message: "Could not follow exam." });
    }
});

// UNFOLLOW EXAM
app.delete("/api/exams/:id/follow", auth, async (req, res) => {
    try {
        await User.findByIdAndUpdate(
            req.user.id,
            { $pull: { followedExams: req.params.id } }
        );

        res.json({ message: "Exam removed from your upcoming dates." });
    } catch (error) {
        console.error("Unfollow error:", error.message);
        res.status(400).json({ message: "Could not unfollow exam." });
    }
});

// MY EXAMS
app.get("/api/my-exams", auth, async (req, res) => {
    try {
        const user = await User.findById(req.user.id).populate({
            path: "followedExams",
            options: { sort: { examDate: 1 } }
        });

        res.json(user ? user.followedExams : []);
    } catch (error) {
        console.error("My exams error:", error.message);
        res.status(500).json({ message: "Could not load your exams." });
    }
});

// HEALTH CHECK
app.get("/api/health", (req, res) => {
    res.json({
        status: "OK",
        message: "ExamDates API is running."
    });
});

// FRONTEND ROUTE
app.get("*path", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

// DATABASE CONNECTION AND SERVER START
const PORT = process.env.PORT || 3000;

async function startServer() {
    try {
        if (!process.env.MONGODB_URI) {
            throw new Error("MONGODB_URI is missing. Check your .env file.");
        }

        if (!process.env.JWT_SECRET) {
            throw new Error("JWT_SECRET is missing from your .env file.");
        }

        await mongoose.connect(process.env.MONGODB_URI);

        console.log("MongoDB connected successfully.");

        const count = await Exam.countDocuments();

        if (count === 0) {
            await Exam.insertMany([
                {
                    title: "JEE Main (Sample)",
                    category: "Engineering",
                    examDate: new Date("2027-01-20"),
                    description: "Sample date. Check the official NTA notice.",
                    isSample: true
                },
                {
                    title: "CUET UG (Sample)",
                    category: "Entrance",
                    examDate: new Date("2027-05-10"),
                    description: "Sample date. Check the official NTA notice.",
                    isSample: true
                },
                {
                    title: "GATE (Sample)",
                    category: "Engineering",
                    examDate: new Date("2027-02-07"),
                    description: "Sample date. Check the official notice.",
                    isSample: true
                },
                {
                    title: "University End Semester (Sample)",
                    category: "University",
                    examDate: new Date("2027-05-25"),
                    description: "Replace this with your university's official schedule.",
                    isSample: true
                }
            ]);

            console.log("Sample exams inserted.");
        }

        app.listen(PORT, () => {
            console.log(`Server running at http://localhost:${PORT}`);
        });

    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
}

startServer();
