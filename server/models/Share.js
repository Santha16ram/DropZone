const mongoose = require('mongoose');

const shareSchema = new mongoose.Schema({
  token: { type: String, required: true, unique: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  publicId: { type: String, required: true },
  filename: { type: String, required: true, maxlength: 240 },
  contentType: { type: String, required: true, maxlength: 255 },
  size: { type: Number, required: true },
  expiresAt: { type: Date, required: true, index: true },
  downloadLimit: { type: Number, default: null },
  downloadCount: { type: Number, default: 0 },
  passwordProtected: { type: Boolean, default: false },
  passwordHash: { type: String, select: false },
}, { timestamps: true });

shareSchema.index({ owner: 1, createdAt: -1 });

const Share = mongoose.models.Share || mongoose.model('Share', shareSchema);

module.exports = { Share };
