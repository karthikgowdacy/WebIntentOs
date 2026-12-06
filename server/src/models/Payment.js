import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    transactionId: { type: String, required: true, trim: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR', uppercase: true, trim: true, maxlength: 3 },
    status: { type: String, enum: ['succeeded', 'failed', 'pending', 'refunded', 'cancelled'], required: true, index: true },
    paymentMethod: { type: String, trim: true, maxlength: 80, default: 'Unknown' },
    initiatedAt: { type: Date, required: true, index: true },
    completedAt: { type: Date, default: null },
    failureCode: { type: String, trim: true, maxlength: 80, default: null },
    failureMessage: { type: String, trim: true, maxlength: 500, default: null },
    merchantReference: { type: String, trim: true, maxlength: 160, default: null },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    isDemo: { type: Boolean, default: false, index: true },
    workspaceId: { type: String, default: null, index: true },
  },
  { timestamps: true }
);

paymentSchema.index({ workspaceId: 1, isDemo: 1, transactionId: 1 }, { unique: true });

export const Payment = mongoose.model('Payment', paymentSchema);
