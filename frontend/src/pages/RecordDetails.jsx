import { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { getErrorMessage } from '../services/api';

const RecordDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [activeTab, setActiveTab] = useState('headings');
  const [linkFilter, setLinkFilter] = useState('');

  useEffect(() => {
    const fetchRecord = async () => {
      setLoading(true);
      setError('');
      try {
        const { data } = await api.get(`/api/scrape/${id}`);
        setRecord(data.record);
      } catch (err) {
        setError(getErrorMessage(err, 'Failed to load record details.'));
      } finally {
        setLoading(false);
      }
    };

    fetchRecord();
  }, [id]);

  const handleDelete = async () => {
    const confirmed = window.confirm(
      'Are you sure you want to permanently delete this scraped record?'
    );
    if (!confirmed) return;

    setDeleting(true);
    try {
      await api.delete(`/api/scrape/${id}`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete record.'));
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="container page-content">
        <div className="card empty-state">
          <div className="spinner" />
          <p className="muted-text">Loading record details...</p>
        </div>
      </div>
    );
  }

  if (error && !record) {
    return (
      <div className="container page-content">
        <div className="alert alert-error">{error}</div>
        <Link to="/dashboard" className="btn btn-outline">
          ← Back to Dashboard
        </Link>
      </div>
    );
  }

  const filteredLinks = (record.links || []).filter((link) => {
    if (!linkFilter.trim()) return true;
    const q = linkFilter.toLowerCase();
    return (
      link.text?.toLowerCase().includes(q) ||
      link.href?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="container page-content">
      <div className="details-top-bar">
        <Link to="/dashboard" className="btn btn-outline btn-sm">
          ← Back to Dashboard
        </Link>
        <button
          type="button"
          className="btn btn-danger btn-sm"
          onClick={handleDelete}
          disabled={deleting}
        >
          {deleting ? 'Deleting...' : 'Delete Record'}
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {/* Metadata Overview */}
      <section className="card details-header-card">
        <div className="details-meta-label">Scraped Page Summary</div>
        <h1>{record.title || 'No title found'}</h1>
        <p className="details-url">
          <a href={record.url} target="_blank" rel="noopener noreferrer">
            {record.url} ↗
          </a>
        </p>
        <p className="details-description">
          <strong>Meta Description:</strong> {record.description || 'No meta description found'}
        </p>

        <div className="details-stats-row">
          <div className="stat-box">
            <span className="stat-num">{record.headings?.length || 0}</span>
            <span className="stat-label">Headings (h1–h3)</span>
          </div>
          <div className="stat-box">
            <span className="stat-num">{record.links?.length || 0}</span>
            <span className="stat-label">Links Found</span>
          </div>
          <div className="stat-box">
            <span className="stat-num">{record.images?.length || 0}</span>
            <span className="stat-label">Image URLs</span>
          </div>
          <div className="stat-box">
            <span className="stat-num-sm">
              {new Date(record.createdAt).toLocaleDateString()}
            </span>
            <span className="stat-label">
              {new Date(record.createdAt).toLocaleTimeString()}
            </span>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'headings' ? 'active' : ''}`}
          onClick={() => setActiveTab('headings')}
        >
          Headings ({record.headings?.length || 0})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'links' ? 'active' : ''}`}
          onClick={() => setActiveTab('links')}
        >
          Links ({record.links?.length || 0})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'images' ? 'active' : ''}`}
          onClick={() => setActiveTab('images')}
        >
          Images ({record.images?.length || 0})
        </button>
      </div>

      {/* Tab Content */}
      <section className="card tab-panel">
        {activeTab === 'headings' && (
          <div>
            {record.headings?.length ? (
              <ul className="headings-list">
                {record.headings.map((h, idx) => (
                  <li key={`${h.level}-${idx}`} className="heading-item">
                    <span className={`level-badge level-${h.level}`}>
                      {h.level.toUpperCase()}
                    </span>
                    <span>{h.text}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted-text">No h1–h3 headings found on this page.</p>
            )}
          </div>
        )}

        {activeTab === 'links' && (
          <div>
            <div className="tab-filter">
              <input
                type="text"
                placeholder="Filter links by text or URL..."
                value={linkFilter}
                onChange={(e) => setLinkFilter(e.target.value)}
              />
            </div>

            {filteredLinks.length ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Anchor Text</th>
                      <th>Target URL (href)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLinks.map((link, idx) => (
                      <tr key={`${link.href}-${idx}`}>
                        <td>{idx + 1}</td>
                        <td>{link.text || '(no text)'}</td>
                        <td>
                          <a
                            href={link.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="break-link"
                          >
                            {link.href}
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted-text">No matching links found.</p>
            )}
          </div>
        )}

        {activeTab === 'images' && (
          <div>
            {record.images?.length ? (
              <div className="images-grid">
                {record.images.map((imgUrl, idx) => (
                  <div key={`${imgUrl}-${idx}`} className="image-card">
                    <div className="image-preview">
                      <img
                        src={imgUrl}
                        alt={`Scraped asset ${idx + 1}`}
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    </div>
                    <a
                      href={imgUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="image-url-link"
                    >
                      {imgUrl}
                    </a>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted-text">No images found on this page.</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

export default RecordDetails;
