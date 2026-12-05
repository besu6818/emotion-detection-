/**
 * History Storage Utility
 * Saves emotion detection results to localStorage with image thumbnails
 */

const HISTORY_KEY = 'emotion_history';
const MAX_RECORDS = 500; // Keep last 500 records

// Monotonic id generator — safe for rapid live captures in the same millisecond
let idCounter = 0;
function nextId() {
    const t = Date.now();
    return t * 1000 + (idCounter = (idCounter + 1) % 1000);
}

/**
 * Save a new analysis result to history
 * @param {Object} result - API response from /predict or /analyze
 * @param {File} imageFile - Original image file
 * @param {string} source - 'Upload' or 'Webcam'
 */
export async function saveToHistory(result, imageFile, source) {
    // Save ALL detections, even without face or low confidence
    if (!result) {
        return;
    }

    try {
        // Convert image to base64 thumbnail (resize to 160x160 for storage efficiency)
        const thumbnail = await createThumbnail(imageFile, 160, 160);

        const record = {
            id: nextId(), // Unique ID (ms + sub-ms counter)
            emotion: result.emotion || 'Unknown',
            confidence: result.confidence || 0,
            source: source,
            faces: result.total_faces || 0,
            date: new Date().toISOString(),
            dateStr: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
            timeStr: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
            thumb: thumbnail,
            probs: result.probabilities || {},
            faceDetected: result.face_detected || false,
        };

        // Get existing history
        const history = getHistory();

        // Add new record at the beginning
        history.unshift(record);

        // Keep only last MAX_RECORDS
        const trimmed = history.slice(0, MAX_RECORDS);

        // Save back to localStorage
        localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));

        return record;
    } catch (error) {
        console.error('Failed to save to history:', error);
        return null;
    }
}

/**
 * Get all history records
 * @returns {Array} Array of history records
 */
export function getHistory() {
    try {
        const stored = localStorage.getItem(HISTORY_KEY);
        if (!stored) return [];

        const parsed = JSON.parse(stored);

        // Convert date strings back to Date objects for sorting
        return parsed.map(record => ({
            ...record,
            date: new Date(record.date),
        }));
    } catch (error) {
        console.error('Failed to load history:', error);
        return [];
    }
}

/**
 * Delete a single record by ID
 * @param {number} id - Record ID to delete
 */
export function deleteRecord(id) {
    const history = getHistory();
    const filtered = history.filter(r => r.id !== id);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(filtered));
}

/**
 * Delete multiple records by IDs
 * @param {Array<number>} ids - Array of record IDs to delete
 */
export function deleteRecords(ids) {
    const history = getHistory();
    const idSet = new Set(ids);
    const filtered = history.filter(r => !idSet.has(r.id));
    localStorage.setItem(HISTORY_KEY, JSON.stringify(filtered));
}

/**
 * Clear all history
 */
export function clearHistory() {
    localStorage.removeItem(HISTORY_KEY);
}

/**
 * Aggregate all history records into stats —
 * per-emotion counts, avg confidence, source breakdown, timeline.
 * Used by the Live page and dashboards for "real" recorded analytics.
 */
export function getHistoryStats() {
    const history = getHistory();
    const byEmotion = {};
    const bySource = {};
    let totalConf = 0;
    let faceCount = 0;

    history.forEach(r => {
        const e = r.emotion || 'Unknown';
        byEmotion[e] = (byEmotion[e] || 0) + 1;
        bySource[r.source || 'Unknown'] = (bySource[r.source || 'Unknown'] || 0) + 1;
        if (r.faceDetected) faceCount++;
        totalConf += (r.confidence || 0);
    });

    const timeline = history
        .slice()
        .sort((a, b) => a.date - b.date)
        .map(r => ({
            t: r.date.getTime(),
            emotion: r.emotion,
            confidence: r.confidence,
            source: r.source,
            faceDetected: r.faceDetected,
        }));

    return {
        total: history.length,
        byEmotion,
        bySource,
        facesDetected: faceCount,
        noFace: history.length - faceCount,
        avgConfidence: history.length ? +(totalConf / history.length).toFixed(1) : 0,
        timeline,
    };
}

/**
 * Create a base64 thumbnail from an image file
 * @param {File} file - Image file
 * @param {number} maxWidth - Maximum width
 * @param {number} maxHeight - Maximum height
 * @returns {Promise<string>} Base64 data URL
 */
function createThumbnail(file, maxWidth, maxHeight) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = (e) => {
            const img = new Image();

            img.onload = () => {
                // Calculate resize dimensions maintaining aspect ratio
                let width = img.width;
                let height = img.height;

                if (width > height) {
                    if (width > maxWidth) {
                        height = (height * maxWidth) / width;
                        width = maxWidth;
                    }
                } else {
                    if (height > maxHeight) {
                        width = (width * maxHeight) / height;
                        height = maxHeight;
                    }
                }

                // Create canvas and resize
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;

                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                // Convert to base64 (JPEG for smaller size)
                const thumbnail = canvas.toDataURL('image/jpeg', 0.8);
                resolve(thumbnail);
            };

            img.onerror = () => reject(new Error('Failed to load image'));
            img.src = e.target.result;
        };

        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
    });
}
