import userModel from "../models/user.model.js";
import { sendEmail } from "../services/mail.service.js";
import jwt from "jsonwebtoken";

export async function Register(req, res) {
  const { username, email, password } = req.body;
  const isUserAlreadyRegistered = await userModel.findOne({
    $or: [{ email }, { username }],
  });
  if (isUserAlreadyRegistered) {
    return res.status(400).json({ message: "User already registered" });
  }

  const user = await userModel.create({ username, email, password });

  const tokenVerification = jwt.sign(
    { userId: user._id },
    process.env.JWT_SECRET,
    { expiresIn: "1d" },
  );

await sendEmail({
  to: email,
  subject: "Verify your email address – StudyHubAi",
  html: `
    <div style="margin:0; padding:40px 20px; background-color:#f5f7fb; font-family:Arial, Helvetica, sans-serif;">
      <div style="max-width:600px; margin:0 auto; background:#ffffff; border-radius:12px; padding:40px;">

        <h1 style="margin:0 0 24px; color:#111827; font-size:28px;">
          Welcome to StudyHubAi 👋
        </h1>

        <p style="margin:0 0 16px; color:#374151; font-size:16px; line-height:1.6;">
          Hi ${username},
        </p>

        <p style="margin:0 0 16px; color:#374151; font-size:16px; line-height:1.6;">
          Thanks for creating your StudyHubAi account. We're excited to have you with us!
        </p>

        <p style="margin:0 0 24px; color:#374151; font-size:16px; line-height:1.6;">
          To get started, please verify your email address by clicking the button below:
        </p>

        <div style="text-align:center; margin:30px 0;">
          <a
            href="http://localhost:5173/verify-email?token=${tokenVerification}"
            style="
              display:inline-block;
              padding:14px 28px;
              background:#4f46e5;
              color:#ffffff;
              text-decoration:none;
              border-radius:8px;
              font-size:16px;
              font-weight:600;
            "
          >
            Verify My Email
          </a>
        </div>

        <p style="margin:0 0 16px; color:#6b7280; font-size:14px; line-height:1.6;">
          If the button above doesn't work, copy and paste the following link into your browser:
        </p>

        <p style="margin:0 0 24px; word-break:break-all; font-size:13px;">
          <a
            href="http://localhost:5173/verify-email?token=${tokenVerification}"
            style="color:#4f46e5;"
          >
            http://localhost:5173/verify-email?token=${tokenVerification}
          </a>
        </p>

        <p style="margin:0 0 16px; color:#6b7280; font-size:14px; line-height:1.6;">
          If you didn't create a StudyHubAi account, you can safely ignore this email.
        </p>

        <hr style="border:none; border-top:1px solid #e5e7eb; margin:30px 0;">

        <p style="margin:0; color:#6b7280; font-size:13px; line-height:1.5;">
          Best regards,<br>
          <strong style="color:#374151;">The StudyHubAi Team</strong>
        </p>

      </div>
    </div>
  `,
});
  return res.status(201).json({
    message: "User registered successfully",
    user: {
      id: user._id,
      username: user.username,
      email: user.email,
    },
  });
}

export async function Login(req, res) {
  const { email, password } = req.body;

  const user = await userModel.findOne({ email });
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    return res.status(401).json({ message: "Invalid credentials" });
  }

  const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, {
    expiresIn: "1d",
  });

  res.cookie("token", token);

  return res.status(200).json({
    message: "Login successful",
    token,
    user: {
      id: user._id,
      username: user.username,
      email: user.email,
    },
  });
}

export async function getMe(req, res) {
  const userId = req.user.userId;

  const user = await userModel.findById(userId);
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  return res.status(200).json({
    user: {
      id: user._id,
      username: user.username,
      email: user.email,
    },
  });
}



export async function Logout(req, res) {
  try {
    res.clearCookie("token", {
      httpOnly: true,
      secure: false, 
      sameSite: "lax",
    });

    return res.status(200).json({ message: "Logged out successfully" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Something went wrong" });
  }
}

export async function verifyEmail(req, res) {
  const { token } = req.query;

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await userModel.findById(decoded.userId);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.isverified = true;
    await user.save();

    return res.status(200).json({ message: "Email verified successfully" });
  } catch (error) {
    return res.status(400).json({ message: "Invalid or expired token" });
  }
}
