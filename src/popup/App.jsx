import React, { useState, useEffect } from 'react';

function App() {
  const [status, setStatus] = useState('CONNECTING'); // CONNECTING, CONNECTED, MONITORING, TRIGGERED, SUCCESS
  const [profileId, setProfileId] = useState('Loading...');
  const [activeProfiles, setActiveProfiles] = useState([]);
  const [myIndex, setMyIndex] = useState(-1);
  const [refreshGap, setRefreshGap] = useState(1000);
  const [keyword, setKeyword] = useState('Associate');
  const [finderId, setFinderId] = useState(null);

  useEffect(() => {
    // Initial fetch
    chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (response) => {
      if (response) {
        setProfileId(response.profileId);
        setRefreshGap(response.refreshGap);
        setActiveProfiles(response.activeProfiles || []);
        setMyIndex(response.myIndex);
        setFinderId(response.finderId);

        if (response.status === 'TRIGGERED' || response.finderId) {
          setFinderId(response.finderId);
          if (String(response.finderId) === String(response.profileId)) {
            setStatus('SUCCESS');
          } else {
            setStatus('TRIGGERED');
          }
        }
        else if (response.isActive) setStatus('MONITORING');
        else setStatus('CONNECTED');
      }
    });

    // Listen for updates
    const listener = (msg) => {
      if (msg.type === 'STATUS_UPDATE') {
        if (msg.activeProfiles) {
          setActiveProfiles(msg.activeProfiles);
          setMyIndex(msg.myIndex);
        }

        if (msg.status === 'TRIGGERED') {
          console.log("Trigger received. Finder:", msg.finderId, "My ID:", profileId);
          setFinderId(msg.finderId);
          // Compare strings carefully
          if (String(msg.finderId) === String(profileId)) {
            setStatus('SUCCESS');
          } else {
            setStatus('TRIGGERED');
          }
        }
        else if (msg.isActive) setStatus('MONITORING');
        else if (msg.isActive === false && status !== 'TRIGGERED' && status !== 'SUCCESS') setStatus('CONNECTED');
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, [status, profileId]);

  const handleStart = () => {
    // Update keyword in storage first
    chrome.storage.local.set({ keyword, isScanning: true });
    // Notify content script
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) chrome.tabs.sendMessage(tabs[0].id, { type: 'UPDATE_CONFIG', keyword, isScanning: true });
    });

    // Notify background to start scheduler
    chrome.runtime.sendMessage({ type: 'START_MONITORING', gap: parseInt(refreshGap) });
    setStatus('MONITORING');
  };

  const handleStop = () => {
    chrome.storage.local.set({ isScanning: false });
    chrome.runtime.sendMessage({ type: 'STOP_MONITORING' });
    setStatus('CONNECTED');
  };

  const getStatusColor = () => {
    switch (status) {
      case 'MONITORING': return 'monitoring';
      case 'SUCCESS': return 'success';
      case 'TRIGGERED': return 'triggered';
      case 'CONNECTED': return 'connected';
      default: return '';
    }
  };

  return (
    <div className="container">
      <div className="header">
        <span className="title">Sync Monitor</span>
        <div className={`status-dot ${getStatusColor()}`} title={status}></div>
      </div>

      <div className="card">
        <div className="input-group">
          <label className="label">Keyword to Detect</label>
          <input
            className="input"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="e.g. Sold Out, Available"
            disabled={status === 'MONITORING'}
          />
        </div>

        <div className="input-group">
          <label className="label">Refresh Gap (ms)</label>
          <input
            className="input"
            type="number"
            value={refreshGap}
            onChange={(e) => setRefreshGap(e.target.value)}
            disabled={status === 'MONITORING'}
          />
        </div>
      </div>

      <div className="status-display">
        {status === 'MONITORING' ? (
          <button className="btn btn-stop" onClick={handleStop}>
            Stop Monitoring
          </button>
        ) : (
          <button className="btn btn-primary" onClick={handleStart}>
            {status === 'TRIGGERED' || status === 'SUCCESS' ? 'Reset & Start' : 'Start Monitoring'}
          </button>
        )}
      </div>

      {status === 'MONITORING' && (
        <div className="activity-indicator">
          Next Refresh: {((activeProfiles.length * refreshGap) / 1000).toFixed(1)}s (Profile {myIndex + 1}/{activeProfiles.length})
        </div>
      )}

      {status === 'SUCCESS' && (
        <div className="activity-indicator" style={{ color: '#22c55e', fontWeight: 'bold' }}>
          🎉 KEYWORD FOUND! (You found it)
        </div>
      )}

      {status === 'TRIGGERED' && (
        <div className="activity-indicator" style={{ color: 'var(--error)' }}>
          🛑 STOPPED. Found by: {finderId || 'Another Profile'}
        </div>
      )}

      <div className="profile-info">
        Profile ID: {profileId} <br />
        Status: {status}
      </div>
    </div>
  );
}

export default App;