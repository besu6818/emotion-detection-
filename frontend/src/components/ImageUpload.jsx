import { useCallback, useRef, useState } from 'react';
import { Upload, X, ImageIcon, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const ACCEPTED = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export default function ImageUpload({ image, onImageSelect, onClear }) {
  // Unique ID per instance — avoids collision when multiple uploads exist on page
  const inputId  = useRef(`img-input-${Math.random().toString(36).slice(2)}`);
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const openPicker = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const handleFile = useCallback((file) => {
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) return;
    onImageSelect(file);
  }, [onImageSelect]);

  const handleInputChange = useCallback((e) => {
    handleFile(e.target.files[0]);
    // Reset so the same file can be re-selected
    e.target.value = '';
  }, [handleFile]);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files[0]);
  }, [handleFile]);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => setDragging(false), []);

  const handleClear = useCallback((e) => {
    // Stop propagation so the drop-zone onClick doesn't fire
    e.stopPropagation();
    onClear();
  }, [onClear]);

  return (
    <AnimatePresence mode="wait">
      {!image ? (
        <motion.div
          key="drop"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={openPicker}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          style={{
            border: `2px dashed ${dragging ? '#4f46e5' : 'var(--border)'}`,
            borderRadius: 12,
            minHeight: 240,
            display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer',
            background: dragging ? 'rgba(79,70,229,0.05)' : 'var(--surface-raised)',
            transition: 'border-color 0.2s, background 0.2s',
          }}
          onMouseEnter={e => { if (!dragging) e.currentTarget.style.borderColor = '#4f46e5'; }}
          onMouseLeave={e => { if (!dragging) e.currentTarget.style.borderColor = 'var(--border)'; }}
        >
          <motion.div
            animate={{ scale: dragging ? 1.1 : 1 }}
            style={{ width: 52, height: 52, borderRadius: 12, background: 'var(--surface-hover)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
            <Upload size={22} color="#4f8ef7" />
          </motion.div>

          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
            {dragging ? 'Drop to upload' : 'Drop your image here'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>
            or click to browse · JPG, PNG, WebP
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'linear-gradient(90deg,#4f46e5,#7c3aed)', color: '#fff', fontSize: 13, fontWeight: 600, padding: '8px 18px', borderRadius: 8, pointerEvents: 'none' }}>
            <ImageIcon size={14} /> Choose File
          </div>

          <input
            ref={inputRef}
            id={inputId.current}
            type="file"
            accept={ACCEPTED.join(',')}
            onChange={handleInputChange}
            style={{ display: 'none' }}
          />
        </motion.div>
      ) : (
        <motion.div
          key="preview"
          initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
          style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border)', background: 'var(--surface-raised)', minHeight: 240 }}
        >
          <img
            src={image}
            alt="preview"
            style={{ width: '100%', height: 260, objectFit: 'contain', background: 'var(--surface-base)', display: 'block' }}
          />

          {/* Success badge */}
          <div style={{
            position: 'absolute', top: 10, left: 10,
            display: 'flex', alignItems: 'center', gap: 5,
            background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.3)',
            borderRadius: 20, padding: '4px 10px',
          }}>
            <CheckCircle2 size={11} color="#22c55e" />
            <span style={{ fontSize: 11, fontWeight: 600, color: '#22c55e' }}>Ready</span>
          </div>

          {/* Clear button — stopPropagation prevents re-opening file picker */}
          <button
            onClick={handleClear}
            style={{
              position: 'absolute', top: 10, right: 10,
              width: 28, height: 28, borderRadius: '50%',
              background: 'rgba(15,21,32,0.85)', border: '1px solid var(--border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer',
            }}
            aria-label="Remove image"
          >
            <X size={14} color="#94a3b8" />
          </button>

          {/* Re-upload overlay on hover */}
          <motion.div
            initial={{ opacity: 0 }}
            whileHover={{ opacity: 1 }}
            onClick={openPicker}
            style={{
              position: 'absolute', inset: 0,
              background: 'rgba(0,0,0,0.45)',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', gap: 8,
            }}
          >
            <Upload size={20} color="#fff" />
            <span style={{ fontSize: 12, fontWeight: 600, color: '#fff' }}>Replace image</span>
          </motion.div>

          {/* Hidden input for re-upload */}
          <input
            ref={inputRef}
            id={inputId.current}
            type="file"
            accept={ACCEPTED.join(',')}
            onChange={handleInputChange}
            style={{ display: 'none' }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
