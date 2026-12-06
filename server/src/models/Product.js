import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160, index: true },
    sku: { type: String, required: true, trim: true, uppercase: true, index: true },
    category: { type: String, required: true, trim: true, maxlength: 80, index: true },
    price: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR', uppercase: true, trim: true, maxlength: 3 },
    specifications: { type: mongoose.Schema.Types.Mixed, default: {} },
    rating: { type: Number, min: 0, max: 5, default: null },
    inStock: { type: Boolean, default: true, index: true },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    isDemo: { type: Boolean, default: false, index: true },
    workspaceId: { type: String, default: null, index: true },
  },
  { timestamps: true }
);

productSchema.index({ name: 'text', description: 'text', sku: 'text', category: 'text' });
productSchema.index({ workspaceId: 1, isDemo: 1, sku: 1 });

export const Product = mongoose.model('Product', productSchema);
