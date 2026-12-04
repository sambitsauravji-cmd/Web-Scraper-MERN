const express = require('express');
const {
  createScrapeRecord,
  getMyScrapedRecords,
  getScrapedRecordById,
  deleteScrapedRecord,
} = require('../controllers/scrapeController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// All scrape routes require an authenticated user
router.use(protect);

router.route('/').post(createScrapeRecord).get(getMyScrapedRecords);
router.route('/:id').get(getScrapedRecordById).delete(deleteScrapedRecord);

module.exports = router;
