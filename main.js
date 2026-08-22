document.addEventListener('DOMContentLoaded', () => {
    const audioSys = new AudioSystem();
    const visualizer = new Visualizer('visualizer-container');

    // UI Elements
    const uploadInput = document.getElementById('audio-upload');
    const playPauseBtn = document.getElementById('play-pause-btn');
    const progressSlider = document.getElementById('progress-slider');
    const currentTimeEl = document.getElementById('current-time');
    const totalTimeEl = document.getElementById('total-time');
    const speedSelector = document.getElementById('speed-selector');

    let isSeeking = false;
    let animationId = null;

    // Formatting utility for time
    function formatTime(seconds) {
        if (isNaN(seconds)) return "0:00";
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return `${m}:${s.toString().padStart(2, '0')}`;
    }

    // Audio file uploaded
    uploadInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            audioSys.loadFile(file);
        }
    });

    // When audio is loaded and ready
    audioSys.onReady = () => {
        playPauseBtn.disabled = false;
        progressSlider.disabled = false;
        speedSelector.disabled = false;
        
        // Wait a brief moment to get duration reliably
        setTimeout(() => {
            const duration = audioSys.getDuration();
            totalTimeEl.textContent = formatTime(duration);
            progressSlider.max = duration;
        }, 200);

        // Auto-play on load
        togglePlay();
    };

    audioSys.onEnd = () => {
        playPauseBtn.textContent = 'Play';
    };

    // Play/Pause button
    function togglePlay() {
        if (audioSys.isPlaying) {
            audioSys.pause();
            playPauseBtn.textContent = 'Play';
        } else {
            audioSys.play();
            playPauseBtn.textContent = 'Pause';
        }
    }
    playPauseBtn.addEventListener('click', togglePlay);

    // Speed Selector
    speedSelector.addEventListener('change', (e) => {
        audioSys.setPlaybackRate(parseFloat(e.target.value));
    });

    // Timeline Slider Interactions
    progressSlider.addEventListener('mousedown', () => { isSeeking = true; });
    progressSlider.addEventListener('touchstart', () => { isSeeking = true; }, {passive: true});
    
    progressSlider.addEventListener('change', (e) => {
        audioSys.seek(parseFloat(e.target.value));
        isSeeking = false;
    });

    progressSlider.addEventListener('input', (e) => {
        currentTimeEl.textContent = formatTime(parseFloat(e.target.value));
    });

    // Main Animation Loop
    function animate() {
        animationId = requestAnimationFrame(animate);

        // Only update FFT and slider if playing to save performance
        if (audioSys.isPlaying) {
            // Update UI
            if (!isSeeking) {
                const current = audioSys.getCurrentTime();
                currentTimeEl.textContent = formatTime(current);
                progressSlider.value = current;
                
                // Keep total duration updated in case metadata took a while to load
                const duration = audioSys.getDuration();
                if (duration && progressSlider.max !== duration.toString()) {
                    totalTimeEl.textContent = formatTime(duration);
                    progressSlider.max = duration;
                }
            }

            // Update 3D Surface
            const freqData = audioSys.getFrequencies();
            visualizer.update(freqData);
        }

        // Always render the scene (maintains visual state when paused)
        visualizer.render();
    }

    // Start loop
    animate();
});