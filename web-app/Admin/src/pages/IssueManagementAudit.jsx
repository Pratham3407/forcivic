import Layout from '../components/Layout';
import './IssueManagementAudit.css';

const issuesData = [
  {
    id: '#ISS-8422',
    thumb: 'https://lh3.googleusercontent.com/aida-public/AB6AXuD8i4v_triF3WSZr3MLRaMCMMJ1Hkeu7SlvIOCJrJH2M66GYDF-KdSSmMlXk4OlTtCZFmDIdyl9EGXqWnvn-bdcY9tLjQBVwMOd7TC76Dex6Mh3t6A9zLRaswuyMLpfxDpJQnYLVMcBA5Ppu-P-CvSynxlmv3mC_exmlE76OayN63pRsaByN2-PA_mdH6NRB3GKrkdaPAdu3OUUh_zZw-0EUx3I-85VZ3B4N8FsAD3NQxnrdpbNdV7SNQ',
    category: 'Water Leakage',
    location: '241 Maple Street',
    ward: 'Ward 03',
    priority: 'Critical',
    priorityClass: 'priority-critical',
    status: 'Open',
    statusDot: 'var(--color-error)',
    assignee: 'R. Simmons',
    assigneeImg: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAJOJo7PtB7t-vRjdUtghM7G8lHvcv7pV_vFOLD9purlrP8F1nwy-dPPFUi2w11ehN7fHF8xNvGxKKyuYixw_mACVsVIR1uP6qARwp026kcBAazx7Pr1gS3j5m2ddmZjiQxeP-G_65tBXqEm-WBSCGo7hJS05rnDal0DRiNThI1bXHFrmMNKcB7_-OUyg27OHjEY7ogl0bFKcHcxpzGLqMKIFZLoEVCSDXE858Wj2gLz_A4Nzoa_owZuA',
    sla: '02:14:05',
    slaClass: 'sla-critical',
  },
  {
    id: '#ISS-8419',
    thumb: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBm2ZpgGMYGvGEQgM65HKGg3CYou4UpClqopzOaOpmWqW54WhxvTve8DjIhagda1XSVG5PW03KYNA8P718LQKL-MAIIcN590y2MxEFw8BrdIQ5fd3cxnJu-MkkUPx7E9wNYeGznBLbxRvy0QN9C-2-7PWmcdr3NP7Dq80Gsaxm-UNKTyoCWyKRfAcNEDfPTU-gGN03g2cGTgcUePTBhJ0LPHg-Xs8R3QRXyvuSGw1zQymY9AV68zI6AzA',
    category: 'Street Light',
    location: '88 Industrial Dr',
    ward: 'Ward 02',
    priority: 'Medium',
    priorityClass: 'priority-medium',
    status: 'In Progress',
    statusDot: 'var(--color-primary)',
    assignee: 'L. Chen',
    assigneeImg: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBLJ8metbB9bvS2Y2ZDpIGHYxgMNeZQY3aGMb_gJm8p9d82KdK7AF4nzWFJGjE9mr92CFw-hfFRYXZKHetWyt8Ls73J1nXSAPsaMUGXl6UPWxOXtSaUJInXdpeKvxXYCcn9AgwDa-i125L45I-IrSaUJlJj25ZXMHP1BnsDrwQq4w_xBd0VwKG5X2Ac23TRonPMjO0odvtJ8MQrUlPQCfInw5I95wri6gU2TfMan5bnWw2Y5NI3SQfZcQ',
    sla: '18:45:12',
    slaClass: 'sla-normal',
  },
  {
    id: '#ISS-8401',
    thumb: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBYj9pGXglPfp01iL3ZUqUwaM2GYhFL-V0fVW7G3I_N8TsjVg6K7qJKtpHCWj5rUqkobiAhsHaEARm_Lb1uCGLjphTOOZUZ1jhOSwhx3196UyOXkhfdAVLk8lvKaxpdUwe7FDz2K2PLAUW9uI8OtLt72A39JsFktqihy5QnXgUg-4r0WWYHlfB9B3U0pjTPXt97lznHpwD4_n0dTFYIDSEuW6dhQMzONN1-1Wm6XL5oLiYoEehIUkktQw',
    category: 'Pothole Repair',
    location: '12 Central Plaza',
    ward: 'Ward 01',
    priority: 'High',
    priorityClass: 'priority-high',
    status: 'Resolved',
    statusDot: 'var(--color-secondary)',
    assignee: 'M. Garcia',
    assigneeImg: 'https://lh3.googleusercontent.com/aida-public/AB6AXuB115uX2MV2Do6S0ofWfQ09WlcehD5TxkHBQHt59uB5s2qKAJDLsD4Gwo4qGmlWy7PnbgNDG-YZo2CIt9XEAVwGyKTuE7KT1iWMfIVqEmSFJy0fvKOlS5uYiuKyOOkTDLGjCpLA-MlKudn6cgJ_CwwVcEK3F4UguEvEgq2gSx9w4o0rJnoKpkI-LdF6WLHNPFDCGTqkOo1KyMXxNF1qdjtQvXehP-I6lYx02slET8g9bRCwWl0nmEeTSg',
    sla: 'Completed',
    slaClass: 'sla-done',
  },
  {
    id: '#ISS-8395',
    thumb: 'https://lh3.googleusercontent.com/aida-public/AB6AXuB4Tfi2FYeGjoFXf3Lq9vowF-8LCUHada-9ZA0XZH5s3g9-4a6rCsFnJ7APr0_4yoGu9hRq-3EsESQSG_H9I14M3KTpnCplGQ1s_eORlojEs26SmBDuLO0By54LLr7mAdz-2r-J461pMdKHxqHMVl1FnjN1bip5mZtpZAJy7K8Ik5sFj4PntAmNt8E6c2f1I-NmQgJGoALZFT7PhTTF_8Ap9H-AEK2vMxScdjpP5zhXaJmdRjIQOGiQEQ',
    category: 'Waste Collection',
    location: 'Riverside Park',
    ward: 'Ward 03',
    priority: 'Low',
    priorityClass: 'priority-low',
    status: 'Scheduled',
    statusDot: 'var(--color-outline-variant)',
    assignee: null,
    sla: '36:12:44',
    slaClass: 'sla-normal',
  },
];

export default function IssueManagementAudit() {
  return (
    <Layout>
      <div className="issues-page">
        {/* Page Header */}
        <div className="issues-header">
          <div>
            <h1 className="page-title">Issue Management</h1>
            <p className="page-subtitle">Manage and monitor city infrastructure requests and alerts across all wards.</p>
          </div>
          <div className="header-actions">
            <button className="btn-outline">
              <span className="material-symbols-outlined">upload</span>
              <span className="btn-text">Export CSV</span>
            </button>
            <button className="btn-outline">
              <span className="material-symbols-outlined">picture_as_pdf</span>
              <span className="btn-text">Export PDF</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="filters-panel">
          <div className="filters-grid">
            <div className="filter-group">
              <label className="filter-label">Department</label>
              <select className="filter-select">
                <option>All Departments</option>
                <option>Sanitation</option>
                <option>Public Works</option>
                <option>Transport</option>
                <option>Water & Sewage</option>
              </select>
            </div>
            <div className="filter-group">
              <label className="filter-label">Status</label>
              <select className="filter-select">
                <option>All Statuses</option>
                <option>Open</option>
                <option>In Progress</option>
                <option>Resolved</option>
                <option>Escalated</option>
              </select>
            </div>
            <div className="filter-group">
              <label className="filter-label">Priority</label>
              <select className="filter-select">
                <option>All Priorities</option>
                <option>Critical</option>
                <option>High</option>
                <option>Medium</option>
                <option>Low</option>
              </select>
            </div>
            <div className="filter-group">
              <label className="filter-label">Ward</label>
              <select className="filter-select">
                <option>All Wards</option>
                <option>Ward 01 (Central)</option>
                <option>Ward 02 (Industrial)</option>
                <option>Ward 03 (Residential)</option>
              </select>
            </div>
          </div>
          <div className="filter-actions">
            <button className="btn-text-primary">Clear Filters</button>
            <button className="btn-primary">Apply Filters</button>
          </div>
        </div>

        {/* Data Grid */}
        <div className="data-grid-wrapper">
          <div className="data-grid-scroll">
            <table className="data-grid">
              <thead>
                <tr>
                  <th className="col-checkbox"><input type="checkbox" /></th>
                  <th>ID</th>
                  <th className="col-thumb">Thumbnail</th>
                  <th>Category</th>
                  <th>Location</th>
                  <th>Ward</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Assigned</th>
                  <th>SLA</th>
                  <th className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {issuesData.map((row) => (
                  <tr key={row.id} className="data-row">
                    <td><input type="checkbox" /></td>
                    <td className="cell-id">{row.id}</td>
                    <td><img className="issue-thumb" src={row.thumb} alt={row.category} /></td>
                    <td>{row.category}</td>
                    <td>{row.location}</td>
                    <td className="cell-ward">{row.ward}</td>
                    <td><span className={`issue-priority ${row.priorityClass}`}>{row.priority}</span></td>
                    <td>
                      <span className="status-indicator">
                        <span className="status-dot" style={{backgroundColor: row.statusDot}}></span>
                        {row.status}
                      </span>
                    </td>
                    <td>
                      {row.assignee ? (
                        <div className="assignee-info">
                          <img className="assignee-thumb" src={row.assigneeImg} alt={row.assignee} />
                          <span>{row.assignee}</span>
                        </div>
                      ) : (
                        <div className="assignee-info">
                          <span className="unassigned-badge">UN</span>
                          <span className="unassigned-text">Unassigned</span>
                        </div>
                      )}
                    </td>
                    <td className={row.slaClass}>{row.sla}</td>
                    <td className="col-actions">
                      <div className="action-btns">
                        <button className="action-btn"><span className="material-symbols-outlined">visibility</span></button>
                        <button className="action-btn"><span className="material-symbols-outlined">edit</span></button>
                        <button className="action-btn"><span className="material-symbols-outlined">more_vert</span></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="pagination-bar">
            <div className="pagination-info">
              Showing <strong>1 - 4</strong> of <strong>1,248</strong> issues
            </div>
            <div className="pagination-controls">
              <div className="rows-per-page">
                <span>Rows per page:</span>
                <select className="pagination-select">
                  <option>10</option>
                  <option>20</option>
                  <option>50</option>
                </select>
              </div>
              <div className="page-nav">
                <button className="page-btn" disabled><span className="material-symbols-outlined">first_page</span></button>
                <button className="page-btn" disabled><span className="material-symbols-outlined">chevron_left</span></button>
                <span className="current-page">1</span>
                <button className="page-btn"><span className="material-symbols-outlined">chevron_right</span></button>
                <button className="page-btn"><span className="material-symbols-outlined">last_page</span></button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
