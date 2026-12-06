import mongoose from 'mongoose';

export const USER_ROLES = ['Admin', 'Manager', 'Member'];
export const USER_STATUSES = ['active', 'pending', 'inactive'];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: false,
      select: false,
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
      default: undefined,
    },
    googleEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: undefined,
    },
    authProviders: {
      type: [String],
      enum: ['password', 'google'],
      default: ['password'],
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'Member',
      index: true,
    },
    jobTitle: {
      type: String,
      trim: true,
      default: 'Product Engineer',
    },
    department: {
      type: String,
      trim: true,
      default: 'Engineering',
    },
    status: {
      type: String,
      enum: USER_STATUSES,
      default: 'active',
      index: true,
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
    workspaceId: {
      type: String,
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const User = mongoose.model('User', userSchema);
