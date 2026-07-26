import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Check, RefreshCw, X } from 'lucide-react';
import { detectPips, getStableCount } from './dominoVision';

const ERRORS = {
  NotAllowedError: 'Permiso denegado. Habilita la cámara para este sitio en los ajustes del navegador.',
  NotFoundError: 'No encontramos una cámara disponible en este dispositivo.',
  NotReadableError: 'Otra aplicación está usando la cámara. Ciérrala y vuelve a intentar.',
  SecurityError: 'El navegador bloqueó la cámara. Abre la app mediante HTTPS.',
};
const stopStream = (stream) => stream?.getTracks().forEach((track) => track.stop());

export default function PipScanner({ players, onClose, onUseScore }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const animationRef = useRef(0);
  const historyRef = useRef([]);
  const lastFrameRef = useRef(0);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [count, setCount] = useState(0);
  const [playerId, setPlayerId] = useState(players[0]?.id ?? '');

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(animationRef.current);
    stopStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const analyze = useCallback((timestamp) => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (video && canvas && video.readyState >= 2 && timestamp - lastFrameRef.current >= 140) {
      lastFrameRef.current = timestamp;
      const width = Math.min(360, video.videoWidth);
      const height = Math.round((video.videoHeight / video.videoWidth) * width);
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(video, 0, 0, width, height);
      const pips = detectPips(context.getImageData(0, 0, width, height));
      const stable = getStableCount(historyRef.current, pips.length);
      historyRef.current = stable.history;
      setCount(stable.count);
      context.drawImage(video, 0, 0, width, height);
      context.strokeStyle = '#22c55e';
      context.lineWidth = 2;
      pips.forEach((pip) => {
        context.beginPath();
        context.arc(pip.x, pip.y, Math.max(pip.radius + 3, 5), 0, Math.PI * 2);
        context.stroke();
      });
    }
    animationRef.current = requestAnimationFrame(analyze);
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setError('');
    setStatus('starting');
    setCount(0);
    historyRef.current = [];
    if (!window.isSecureContext) {
      setStatus('error');
      setError('La cámara requiere HTTPS. Abre la versión segura de esta app.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setError('Este navegador no permite usar la cámara. Prueba Safari o Chrome actualizado.');
      return;
    }
    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { exact: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
      } catch (cameraError) {
        if (cameraError.name !== 'OverconstrainedError') throw cameraError;
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        });
      }
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setStatus('error');
        setError('La cámara se desconectó. Pulsa “Reintentar” para activarla de nuevo.');
      });
      setStatus('scanning');
      animationRef.current = requestAnimationFrame(analyze);
    } catch (cameraError) {
      setStatus('error');
      setError(ERRORS[cameraError.name] ?? 'No pudimos iniciar la cámara. Revisa los permisos e inténtalo otra vez.');
    }
  }, [analyze, stopCamera]);

  useEffect(() => stopCamera, [stopCamera]);

  const close = () => {
    stopCamera();
    onClose();
  };
  const useScore = () => {
    stopCamera();
    onUseScore(playerId, count);
  };

  return (
    <div className="camera-backdrop" role="presentation">
      <section className="camera-modal" role="dialog" aria-modal="true" aria-labelledby="camera-title">
        <header className="camera-header">
          <div><span>Conteo en el dispositivo</span><h2 id="camera-title">Escanear fichas</h2></div>
          <button className="camera-close" onClick={close} aria-label="Cerrar cámara"><X /></button>
        </header>
        <div className="camera-stage">
          <video ref={videoRef} className="camera-video" playsInline muted aria-label="Vista de la cámara" />
          <canvas ref={canvasRef} className="camera-overlay" aria-hidden="true" />
          {status !== 'scanning' && (
            <div className="camera-empty">
              {status === 'error' ? <CameraOff size={46} /> : <Camera size={46} />}
              {status === 'idle' && <p>Apunta a todas las fichas y mantén el teléfono quieto.</p>}
              {status === 'starting' && <p>Activando cámara…</p>}
              {status === 'error' && <p role="alert">{error}</p>}
              {status !== 'starting' && (
                <button className="camera-primary" onClick={startCamera}>
                  {status === 'error' ? <RefreshCw size={20} /> : <Camera size={20} />}
                  {status === 'error' ? 'Reintentar' : 'Activar cámara'}
                </button>
              )}
            </div>
          )}
          {status === 'scanning' && <div className="scan-guide" aria-hidden="true"><i /><i /><i /><i /></div>}
        </div>
        <div className="camera-result" aria-live="polite" aria-atomic="true">
          <span>Puntos visibles</span><strong>{count}</strong>
          <small>Los círculos verdes indican las pintas detectadas.</small>
        </div>
        <div className="camera-tips"><span>Buena luz</span><span>Fichas separadas</span><span>Vista perpendicular</span></div>
        <div className="camera-actions">
          <label htmlFor="camera-player">Agregar a
            <select id="camera-player" value={playerId} onChange={(event) => setPlayerId(event.target.value)}>
              {players.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}
            </select>
          </label>
          <button className="camera-use-score" onClick={useScore} disabled={status !== 'scanning'}>
            <Check size={20} /> Usar {count} puntos
          </button>
        </div>
        <p className="camera-privacy">Privacidad: las imágenes se procesan en tu teléfono y nunca se suben.</p>
      </section>
    </div>
  );
}
