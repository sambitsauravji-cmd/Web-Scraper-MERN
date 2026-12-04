const ScrapedData = require('../models/ScrapedData');
const { scrapeWebsite } = require('../utils/scraper');
const { isValidHttpUrl } = require('../utils/validators');

/**
 * Escapes special RegExp characters in user-supplied search strings.
 */
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * @desc    Scrape a website URL and save the result for the logged-in user
 * @route   POST /api/scrape
 * @access  Private
 */
const createScrapeRecord = async (req, res, next) => {
  try {
    const { url } = req.body;

    if (!url || typeof url !== 'string' || !url.trim()) {
      const error = new Error('Please enter a website URL to scrape.');
      error.statusCode = 400;
      return next(error);
    }

    if (!isValidHttpUrl(url)) {
      const error = new Error(
        'Invalid URL. Please enter a complete URL starting with http:// or https://'
      );
      error.statusCode = 400;
      return next(error);
    }

    const scrapedContent = await scrapeWebsite(url.trim());

    const record = await ScrapedData.create({
      user: req.user._id,
      url: scrapedContent.url,
      title: scrapedContent.title,
      description: scrapedContent.description,
      headings: scrapedContent.headings,
      links: scrapedContent.links,
      images: scrapedContent.images,
    });

    res.status(201).json({
      success: true,
      message: 'Website scraped and saved successfully.',
      record,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * @desc    List all scraped records belonging to the logged-in user (supports search & pagination)
 * @route   GET /api/scrape
 * @access  Private
 */
const getMyScrapedRecords = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 8, 1), 50);
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const query = { user: req.user._id };

    if (search) {
      const safeRegex = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { url: safeRegex },
        { title: safeRegex },
        { description: safeRegex },
      ];
    }

    const skip = (page - 1) * limit;

    const [records, total] = await Promise.all([
      ScrapedData.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      ScrapedData.countDocuments(query),
    ]);

    res.status(200).json({
      success: true,
      records,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(Math.ceil(total / limit), 1),
      },
    });
  } catch (err) {
    next(err);
  }
};

/**
 * @desc    Get a single scraped record by ID (owner only)
 * @route   GET /api/scrape/:id
 * @access  Private
 */
const getScrapedRecordById = async (req, res, next) => {
  try {
    const record = await ScrapedData.findById(req.params.id);

    if (!record) {
      const error = new Error('Scraped record not found.');
      error.statusCode = 404;
      return next(error);
    }

    if (record.user.toString() !== req.user._id.toString()) {
      const error = new Error('Forbidden: You do not have access to this record.');
      error.statusCode = 403;
      return next(error);
    }

    res.status(200).json({
      success: true,
      record,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * @desc    Delete a scraped record by ID (owner only)
 * @route   DELETE /api/scrape/:id
 * @access  Private
 */
const deleteScrapedRecord = async (req, res, next) => {
  try {
    const record = await ScrapedData.findById(req.params.id);

    if (!record) {
      const error = new Error('Scraped record not found.');
      error.statusCode = 404;
      return next(error);
    }

    if (record.user.toString() !== req.user._id.toString()) {
      const error = new Error('Forbidden: You can only delete your own records.');
      error.statusCode = 403;
      return next(error);
    }

    await record.deleteOne();

    res.status(200).json({
      success: true,
      message: 'Scraped record deleted successfully.',
      id: req.params.id,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createScrapeRecord,
  getMyScrapedRecords,
  getScrapedRecordById,
  deleteScrapedRecord,
};
