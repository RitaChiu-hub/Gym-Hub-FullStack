const express = require("express");
const router  = express.Router();
const { register, login, updateEmail, updatePassword, forgotPassword, resetPassword } = require("../controllers/authController");
const { verifyToken } = require("../middleware/auth");

router.post("/register",  register);
router.post("/login",     login);
router.put("/email",      verifyToken, updateEmail);
router.put("/password",   verifyToken, updatePassword);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password",  resetPassword);

module.exports = router;