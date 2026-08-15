import Layout from '../components/Layout';
import './WorkforceOperations.css';

const workersData = [
  {
    name: 'Alex Rivera', dept: 'Public Works', status: 'AVAILABLE', statusClass: 'available',
    workload: 65, barColor: 'var(--color-primary)', issues: '04', stars: 4.5,
    action: 'View Deployment History',
    img: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCBNOwRDo_ljuIQaXBg0h2C1BoYgvcNOOlT9mFJPOy7_typf51xruNgjEsyS9o1C4Uw_rf6F453CSBaQzfhAAsdJneMnvVksXzhUgyw6rfNTdNxjYvb347PeAFjKgEkSYHv6PlVWONMify_QYd97kgoypRxWKlWW7_I-5qplDZBf1WeAdMbfiv_3-fZbKJ9OIRHQVcH6WR9ygNGgDQuoAW02pO1V5K9coh5cfGZgdMypCR5Wltimeok5g',
  },
  {
    name: 'Sarah Jenkins', dept: 'Sanitation', status: 'BUSY', statusClass: 'busy',
    workload: 92, barColor: 'var(--color-error)', issues: '07', stars: 5,
    action: 'Assign New Task',
    img: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAzMDVYJP7CTDD8iXiTrTrYfS3qC4csr_w93DT25PILrE9pyBtfkxz2A0Me7UJIi2qo9IdBNJxgX7BKadp9p0sAD8i-Y2KHc3ZG_waysDnO25c82BL-67qp6zH4bfn4MUjRW6rAd5-E7tdEdGs7Tqj-C21dCqBixd2ionilroyVNbny5nD1oZTnamrKM1et5IlMOC1RVn9_yJsOm6EkGYN0r8ogkmTjBhw5Mzis_pKH2c_17DXNC5KV8A',
  },
  {
    name: 'James Wilson', dept: 'Utilities', status: 'ON LEAVE', statusClass: 'leave',
    workload: 0, barColor: 'var(--color-outline)', issues: '00', stars: 4,
    action: 'Returns: Oct 24',
    img: 'https://lh3.googleusercontent.com/aida-public/AB6AXuB3R-uDWI-2FviO4vLlnkPrLmzujacmI2VV8P4oHco1yom6_yqHRp1g9HENodeYVcFGCs2qQpaYpF4bf4Sl9Af0Uhi3l4Lr6W1Vep16JmtDPYJRJ3ro0-GCy_9LqIalO8fNK-s2B423j75WD15_oLS9UE-B5YrlqP5rIplSsq6Cdr2J1l4RVm0khokI_xqOz8mAF7BWm-aiiCdMIxjUORHP-iV9Sb7ZKajDbKrdONwX5DjzTAk_fPylOA',
  },
  {
    name: 'Maya Chen', dept: 'Public Works', status: 'AVAILABLE', statusClass: 'available',
    workload: 30, barColor: 'var(--color-primary)', issues: '02', stars: 4.5,
    action: 'Reassign Route',
    img: 'https://lh3.googleusercontent.com/aida-public/AB6AXuA4BDnX3WhWBcypj2kalkQEc1iL2dV0msaXjQEGUbdfFK0sdFPvlvShzu7KkdEA2OufesBuERO7k5XnWGSneIqs_jldi8gZhfLfjLIvAVm_6i9grHD6k5Uu5P4wpnNPdYwkmGVc_bf-Jmzz5bnpwRQH7gKPMSXC5T4BHyM5cs-Dxom7O0JvGKvtQDXu2i4RYCFVUtyK8g0yOAXyOCZAgU5sLCg7hDv8F9oKxVg8_suWl_gkSkC7jw1C1Q',
  },
  {
    name: 'David Miller', dept: 'Public Works', status: 'BUSY', statusClass: 'busy',
    workload: 78, barColor: 'var(--color-primary)', issues: '05', stars: 4,
    action: 'Details',
    img: 'https://lh3.googleusercontent.com/aida-public/AB6AXuALWpvcxRtDL8uX3W7Mpsvr7-MPdcgJwat13jZdb6vmfwbKLO_kbEttZtmPYGdPiRI40mXo-YjjU39qNwbsFY8R3apHHVjQsU6yH_e3vMah6E9Dfb8xj78X2WrfTj8086Y8o_ScoSk1w9OuODTrVprA0j8c27aKwQvkKXqHBRd8zIF4XC6f2ppmjuIEKY1KjCJsv8SJBojacZJKY9uSe_SkJqcgSCU0_431pKN1xeNW7Fq5qCWZS-DjvA',
  },
  {
    name: 'Elena Rodriguez', dept: 'Utilities', status: 'AVAILABLE', statusClass: 'available',
    workload: 42, barColor: 'var(--color-primary)', issues: '03', stars: 5,
    action: 'Details',
    img: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDxu_BI6-HGyCjg-1ZhB65NE2uV3tJqUcBcc9gT1HkAb0k4yloNzsl8PaDelnwmNe2qp-rQxzaMwFPtqsxNSCD9vvoBiDi64ToP-Y6Vii9kKDHdYrRL9gqw0DPpUi2r0xmnSzVZGClHme__znoz7mUxtJRzn-rPBAe-vCitn44zIMbGz5cekYa909c91PtyHnXNNmvxPvqjAU0axh4kH_Wrha_h1VoWCnPMrRBCWBt0HBGkNZOdyCOE7g',
  },
];

function StarRating({ stars }) {
  const full = Math.floor(stars);
  const hasHalf = stars % 1 >= 0.5;
  const items = [];
  for (let i = 0; i < full; i++) {
    items.push(<span key={`f${i}`} className="material-symbols-outlined star-filled">star</span>);
  }
  if (hasHalf) {
    items.push(<span key="h" className="material-symbols-outlined star-half">star_half</span>);
  }
  return <div className="star-rating">{items}</div>;
}

export default function WorkforceOperations() {
  return (
    <Layout>
      <div className="workers-page">
        {/* Content area with cards + sidebar */}
        <div className="workers-layout">
          {/* Left: Header + Grid */}
          <div className="workers-main">
            <header className="workers-header">
              <div>
                <h1 className="page-title">Worker Management Hub</h1>
                <p className="page-subtitle">Real-time status and allocation for municipal personnel.</p>
              </div>
              <div className="workers-filters">
                <select className="filter-select-sm">
                  <option>All Departments</option>
                  <option>Public Works</option>
                  <option>Sanitation</option>
                  <option>Utilities</option>
                </select>
                <button className="btn-filter">
                  <span className="material-symbols-outlined">filter_list</span>
                  <span>Advanced Filters</span>
                </button>
              </div>
            </header>

            <div className="workers-grid">
              {workersData.map((w) => (
                <div key={w.name} className={`worker-card ${w.statusClass === 'leave' ? 'on-leave' : ''}`}>
                  <div className="worker-top">
                    <div className="worker-identity">
                      <div className="worker-avatar">
                        <img src={w.img} alt={w.name} />
                      </div>
                      <div>
                        <h3 className="worker-name">{w.name}</h3>
                        <p className="worker-dept">{w.dept}</p>
                      </div>
                    </div>
                    <div className="worker-status-area">
                      <div className={`status-toggle ${w.statusClass}`}></div>
                      <span className={`status-label ${w.statusClass}`}>{w.status}</span>
                    </div>
                  </div>

                  <div className={`workload-section ${w.statusClass === 'leave' ? 'dimmed' : ''}`}>
                    <div className="workload-header">
                      <span>Workload Capacity</span>
                      <strong>{w.workload}%</strong>
                    </div>
                    <div className="workload-track">
                      <div className="workload-fill" style={{width: `${w.workload}%`, backgroundColor: w.barColor}}></div>
                    </div>
                  </div>

                  <div className="worker-stats">
                    <div className="stat-box">
                      <p className="stat-label">Active Issues</p>
                      <p className="stat-value">{w.issues}</p>
                    </div>
                    <div className="stat-box stat-divider">
                      <p className="stat-label">Rating</p>
                      <StarRating stars={w.stars} />
                    </div>
                  </div>

                  <button className={`worker-action-btn ${w.statusClass === 'leave' ? 'disabled-action' : ''}`}>
                    {w.action}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Insights Panel */}
          <aside className="insights-panel">
            <h2 className="insights-title">Insights Panel</h2>

            {/* Fleet Statistics */}
            <section className="insight-section">
              <h3 className="insight-heading">Fleet Statistics</h3>
              <div className="stat-cards">
                <div className="stat-card">
                  <p className="stat-card-label">TOTAL WORKERS</p>
                  <p className="stat-card-value primary">142</p>
                </div>
                <div className="stat-card">
                  <p className="stat-card-label">AVG RATING</p>
                  <p className="stat-card-value secondary">4.8</p>
                </div>
              </div>
            </section>

            {/* Dept Capacity */}
            <section className="insight-section">
              <div className="insight-heading-row">
                <h3 className="insight-heading">Dept. Capacity</h3>
                <span className="material-symbols-outlined" style={{fontSize: '16px', color: 'var(--color-outline)', cursor: 'pointer'}}>info</span>
              </div>
              <div className="capacity-bars">
                <div className="cap-bar">
                  <div className="cap-bar-header"><span>Public Works</span><strong>88%</strong></div>
                  <div className="cap-track"><div className="cap-fill" style={{width: '88%', backgroundColor: 'var(--color-primary)'}}></div></div>
                </div>
                <div className="cap-bar">
                  <div className="cap-bar-header"><span>Sanitation</span><strong>64%</strong></div>
                  <div className="cap-track"><div className="cap-fill" style={{width: '64%', backgroundColor: 'var(--color-primary)'}}></div></div>
                </div>
                <div className="cap-bar">
                  <div className="cap-bar-header"><span>Utilities</span><strong>95%</strong></div>
                  <div className="cap-track"><div className="cap-fill" style={{width: '95%', backgroundColor: 'var(--color-error)'}}></div></div>
                </div>
                <div className="cap-bar">
                  <div className="cap-bar-header"><span>Parks & Rec</span><strong>32%</strong></div>
                  <div className="cap-track"><div className="cap-fill" style={{width: '32%', backgroundColor: 'var(--color-secondary)'}}></div></div>
                </div>
              </div>
            </section>

            {/* Personnel Status Chart */}
            <section className="insight-section chart-section">
              <h3 className="insight-heading">Personnel Status</h3>
              <div className="bar-chart">
                <div className="bar-col">
                  <div className="bar-visual" style={{height: '70%', backgroundColor: 'var(--color-secondary)'}}></div>
                  <span className="bar-label">AVAIL</span>
                </div>
                <div className="bar-col">
                  <div className="bar-visual" style={{height: '45%', backgroundColor: 'var(--color-primary)'}}></div>
                  <span className="bar-label">BUSY</span>
                </div>
                <div className="bar-col">
                  <div className="bar-visual" style={{height: '15%', backgroundColor: 'var(--color-outline)'}}></div>
                  <span className="bar-label">LEAVE</span>
                </div>
              </div>
            </section>

            {/* Alert */}
            <section className="insight-section">
              <h3 className="insight-heading">Urgent Staffing</h3>
              <div className="alert-box">
                <span className="material-symbols-outlined">warning</span>
                <div>
                  <p className="alert-title">Utility Shortage</p>
                  <p className="alert-desc">95% capacity in Sector 4. Reallocation required.</p>
                </div>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </Layout>
  );
}
