const mongoose = require('mongoose');
const { isValidHttpUrl } = require('../utils/validators');

const headingSchema = new mongoose.Schema(
  {
    level: {
      type: String,
      enum: ['h1', 'h2', 'h3'],
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false }
);

const linkSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      trim: true,
      default: '(no text)',
    },
    href: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false }
);

const scrapedDataSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Scraped record must belong to a user'],
      index: true,
    },
    url: {
      type: String,
      required: [true, 'Please provide a website URL'],
      trim: true,
      validate: {
        validator: isValidHttpUrl,
        message: 'Please provide a valid HTTP or HTTPS URL',
      },
    },
    title: {
      type: String,
      trim: true,
      default: 'No title found',
    },
    description: {
      type: String,
      trim: true,
      default: 'No meta description found',
    },
    headings: {
      type: [headingSchema],
      default: [],
    },
    links: {
      type: [linkSchema],
      default: [],
    },
    images: {
      type: [String],
      default: [],
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    // Explicitly set MongoDB collection name as required by CSE 3395 spec
    collection: 'scraped_data',
  }
);

module.exports = mongoose.model('ScrapedData', scrapedDataSchema);
