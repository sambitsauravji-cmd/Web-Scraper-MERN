import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../services/api';

const SAMPLE_URLS = [
  'https://example.com',
  'https://news.ycombinator.com',
  'https://books.toscrape.com',
];

const Dashboard = () => {
  const [url, setUrl] = useState('');
  const [scraping, setScraping] = useState(false);
  const [scrapeError, setScrapeError] = useState('');
  const [scrapeSuccess, setScrapeSuccess] = useState('');

  const [records, setRecords] = useState([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [listError, setListError] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 6,
    totalPages: 1,
  });

  const fetchRecords = useCallback(async (pageNum = page, searchTerm = activeSearch) => {
    setLoadingRecords(true);
    setListError('');
    try {
      const { data } = await api.get('/api/scrape', {
        params: {
          page: pageNum,
          limit: 6,
          search: searchTerm || undefined,
        },
      });
      setRecords(data.records || []);
      setPagination(data.pagination || { total: 0, page: 1, limit: 6, totalPages: 1 });
    } catch (err) {
      setListError(getErrorMessage(err, 'Failed to load your scraped records.'));
    } finally {
      setLoadingRecords(false);
    }
  }, [page, activeSearch]);

  useEffect(() => {
    fetchRecords(page, activeSearch);
  }, [page, activeSearch, fetchRecords]);

  const handleScrape = async (e) => {
    e.preventDefault();
    setScrapeError('');
    setScrapeSuccess('');

    const trimmed = url.trim();
    if (!trimmed) {
      setScrapeError('Please enter a website URL.');
      return;
    }

    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setScrapeError('URL must start with http:// or https://');
        return;
      }
    } catch {
      setScrapeError('Please enter a valid URL (e.g., https://example.com).');
      return;
    }

    setScraping(true);
    try {
      const { data } = await api.post('/api/scrape', { url: trimmed });
      setScrapeSuccess(`Scraped "${data.record.title}" successfully!`);
      setUrl('');
      setPage(1);
      setActiveSearch('');
      setSearchInput('');
      await fetchRecords(1, '');
    } catch (err) {
      setScrapeError(getErrorMessage(err, 'Failed to scrape the website.'));
    } finally {
      setScraping(false);
    }
  };

  const handleDelete = async (id, title) => {
    const confirmed = window.confirm(
      `Delete scraped record "${title || 'Untitled'}"? This action cannot be undone.`
    );
    if (!confirmed) return;

    setDeletingId(id);
    setListError('');
    try {
      await api.delete(`/api/scrape/${id}`);
      const nextPage = records.length === 1 && page > 1 ? page - 1 : page;
      if (nextPage !== page) {
        setPage(nextPage);
      } else {
        await fetchRecords(nextPage, activeSearch);
      }
    } catch (err) {
      setListError(getErrorMessage(err, 'Failed to delete record.'));
    } finally {
      setDeletingId(null);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setActiveSearch(searchInput.trim());
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setActiveSearch('');
    setPage(1);
  };

  return (
    <div className="container page-content">
      {/* Scrape URL Card */}
      <section className="card scrape-box">
        <div className="section-header">
          <div>
            <h1>Scrape a Website</h1>
            <p className="subtitle">
              Extract page title, meta description, headings (h1–h3), links, and image URLs.
            </p>
          </div>
        </div>

        {scrapeError && <div className="alert alert-error">{scrapeError}</div>}
        {scrapeSuccess && <div className="alert alert-success">{scrapeSuccess}</div>}

        <form onSubmit={handleScrape} className="scrape-form">
          <input
            type="url"
            placeholder="https://example.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={scraping}
            aria-label="Website URL to scrape"
            required
          />
          <button type="submit" className="btn btn-primary" disabled={scraping}>
            {scraping ? 'Scraping...' : 'Scrape URL'}
          </button>
        </form>

        <div className="sample-row">
          <span className="muted-text">Try sample:</span>
          {SAMPLE_URLS.map((sample) => (
            <button
              key={sample}
              type="button"
              className="chip"
              onClick={() => setUrl(sample)}
              disabled={scraping}
            >
              {sample.replace(/^https?:\/\//, '')}
            </button>
          ))}
        </div>
      </section>

      {/* Saved Records List */}
      <section className="records-section">
        <div className="records-toolbar">
          <div>
            <h2>Saved Scrapes ({pagination.total})</h2>
            <p className="muted-text">Stored in MongoDB collection: <code>scraped_data</code></p>
          </div>

          <form onSubmit={handleSearchSubmit} className="search-form">
            <input
              type="text"
              placeholder="Search by title, URL, or description..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <button type="submit" className="btn btn-outline">
              Search
            </button>
            {activeSearch && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleClearSearch}
              >
                Clear
              </button>
            )}
          </form>
        </div>

        {listError && <div className="alert alert-error">{listError}</div>}

        {loadingRecords ? (
          <div className="card empty-state">
            <div className="spinner" />
            <p className="muted-text">Loading scraped records...</p>
          </div>
        ) : records.length === 0 ? (
          <div className="card empty-state">
            <h3>No records found</h3>
            <p className="muted-text">
              {activeSearch
                ? `No scraped pages match "${activeSearch}".`
                : 'Enter a website URL above to save your first scraped record.'}
            </p>
          </div>
        ) : (
          <>
            <div className="records-grid">
              {records.map((item) => (
                <article key={item._id} className="card record-card">
                  <div className="record-card-body">
                    <h3 className="record-title" title={item.title}>
                      {item.title || 'No title found'}
                    </h3>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="record-url"
                    >
                      {item.url}
                    </a>
                    <p className="record-desc">
                      {item.description || 'No meta description found'}
                    </p>
                  </div>

                  <div className="record-stats">
                    <span className="stat-pill">{item.headings?.length || 0} Headings</span>
                    <span className="stat-pill">{item.links?.length || 0} Links</span>
                    <span className="stat-pill">{item.images?.length || 0} Images</span>
                  </div>

                  <div className="record-footer">
                    <span className="muted-text small-text">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                    <div className="record-actions">
                      <Link
                        to={`/records/${item._id}`}
                        className="btn btn-sm btn-primary"
                      >
                        View Details
                      </Link>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => handleDelete(item._id, item.title)}
                        disabled={deletingId === item._id}
                      >
                        {deletingId === item._id ? 'Deleting...' : 'Delete'}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {pagination.totalPages > 1 && (
              <div className="pagination">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </button>
                <span className="muted-text">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};

export default Dashboard;
