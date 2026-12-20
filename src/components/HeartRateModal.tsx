import React, { useEffect } from 'react';
import { HeartRateMonitorState } from '../hooks/useHeartRateMonitor';

interface HeartRateModalProps {
  open: boolean;
  hr: HeartRateMonitorState;
  onClose: () => void;
}

export const HeartRateModal: React.FC<HeartRateModalProps> = ({ open, hr, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isConnected = hr.status === 'connected';
  const isBusy = hr.status === 'connecting' || hr.status === 'reconnecting';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Live Heart Rate Monitor"
      onClick={onClose}
    >
      <div className="modal-card hr-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="hr-modal-head">
          <div className="hr-modal-title-wrap">
            <span className="hr-modal-eyebrow">BLUETOOTH HEART RATE</span>
            <h2 className="hr-modal-title">
              {isConnected ? hr.deviceName ?? 'Heart Rate Sensor' : 'Connect Fitbit Air / HR Band'}
            </h2>
          </div>
          <button
            type="button"
            className="btn-icon-subtle"
            aria-label="Close heart rate modal"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {isConnected ? (
          <div className="hr-live-panel">
            <div className="hr-live-readout-row">
              <span
                className={`hr-heart-icon ${hr.bpm !== null && !hr.isStale ? 'is-beating' : ''}`}
                style={hr.zone ? { color: hr.zone.color } : undefined}
                aria-hidden="true"
              >
                ♥
              </span>
              <strong className="hr-live-bpm">
                {hr.bpm !== null && !hr.isStale ? hr.bpm : '--'}
              </strong>
              <span className="hr-live-unit">BPM</span>
            </div>

            {hr.zone && !hr.isStale && (
              <span
                className="hr-zone-badge"
                style={{
                  borderColor: hr.zone.color,
                  color: hr.zone.color,
                }}
              >
                Zone {hr.zone.num} · {hr.zone.label}
              </span>
            )}

            {(hr.isStale || hr.bpm === null) && (
              <p className="hr-helper-note">
                {hr.statusDetail ?? `Waiting for next beat from ${hr.deviceName ?? 'sensor'}...`}
              </p>
            )}

            <div className="hr-stats-grid">
              <div className="hr-stat-box">
                <span className="hr-stat-label">Current</span>
                <strong className="hr-stat-val">{hr.bpm ?? '--'}</strong>
              </div>
              <div className="hr-stat-box">
                <span className="hr-stat-label">Session Avg</span>
                <strong className="hr-stat-val">{hr.avgBpm ?? '--'}</strong>
              </div>
              <div className="hr-stat-box">
                <span className="hr-stat-label">Session Peak</span>
                <strong className="hr-stat-val">{hr.maxBpm ?? '--'}</strong>
              </div>
            </div>

            <div className="hr-modal-actions">
              <button type="button" className="btn-secondary" onClick={hr.resetStats}>
                Reset Stats
              </button>
              <button type="button" className="btn-danger-ghost" onClick={hr.disconnect}>
                Disconnect
              </button>
            </div>
          </div>
        ) : (
          <div className="hr-setup-panel">
            {!hr.isSupported ? (
              <div className="hr-unsupported-box">
                <strong>Chrome on Android / Desktop Required</strong>
                <p>
                  This browser blocks Web Bluetooth. Open Gladiator Lift in{' '}
                  <strong>Chrome on Android</strong> (or Bluefy on iPhone) to stream live BPM from
                  your Fitbit Air.
                </p>
              </div>
            ) : (
              <>
                <p className="hr-setup-lead">
                  Stream live beat-by-beat BPM straight into the top bar next to your name — no
                  account or API setup needed.
                </p>

                <ol className="hr-setup-steps">
                  <li>
                    Open the <strong>Google Health</strong> app → tap <strong>Devices</strong> →{' '}
                    <strong>Fitbit Air</strong>
                  </li>
                  <li>
                    Tap <strong>Share heart rate</strong> and toggle <strong>Always visible</strong>
                  </li>
                  <li>
                    Tap <strong>Connect Heart Rate Broadcast</strong> below and pick your band
                  </li>
                </ol>

                {hr.statusDetail && isBusy && (
                  <p className="hr-progress-banner" role="status">
                    {hr.statusDetail}
                  </p>
                )}

                {hr.error && (
                  <p className="hr-error-banner" role="alert">
                    {hr.error}
                  </p>
                )}

                {isBusy ? (
                  <button
                    type="button"
                    className="btn-secondary hr-connect-btn"
                    onClick={hr.disconnect}
                  >
                    Cancel Connection
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn-primary hr-connect-btn"
                      onClick={() => void hr.connect(false)}
                    >
                      {hr.lastDeviceName
                        ? `Connect ${hr.lastDeviceName}`
                        : 'Connect Heart Rate Broadcast'}
                    </button>

                    <button
                      type="button"
                      className="btn-ghost hr-alt-scan-btn"
                      onClick={() => void hr.connect(true)}
                    >
                      Don&apos;t see your band? Scan by device name
                    </button>
                  </>
                )}

                <p className="hr-compat-note">
                  Works with Fitbit Air, Fitbit Charge 6, Polar, Garmin HR Broadcast, Wahoo, and any
                  standard Bluetooth heart rate monitor.
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
