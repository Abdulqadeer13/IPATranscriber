document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const wordInput = document.getElementById('word-input');
    const form = document.getElementById('transcribe-form');
    const submitBtn = document.getElementById('submit-btn');
    const errorMsg = document.getElementById('error-message');
    
    // Cards
    const resultsGrid = document.getElementById('results');
    const card1 = document.getElementById('card-agent-1');
    const card2 = document.getElementById('card-agent-2');
    const card3 = document.getElementById('card-agent-3');
    
    // Result areas
    const res1 = document.getElementById('result-1');
    const res2 = document.getElementById('result-2');
    const res3 = document.getElementById('result-3');
    
    // --- Local Phonetic Rule Engine (Approximation) ---
    
    /**
     * Agent 1: Text to IPA (Simplified Rule-Based)
     * Note: English spelling is highly irregular. This is a basic heuristics engine.
     */
    function generateIPA(word) {
        let w = word.toLowerCase().trim();
        
        // Very basic dictionary for common words to improve accuracy
        const dict = {
            "happy": "/[*hæp].[i]/",
            "photography": "/fə.[*tɒɡ].[rə].[fi]/",
            "information": "/#ɪn.[fər].[*meɪ].[ʃən]/",
            "hello": "/hə.[*loʊ]/",
            "world": "/[*wɜːrld]/",
            "computer": "/kəm.[*pjuː].[tər]/",
            "language": "/[*læŋ].[ɡwɪdʒ]/",
            "example": "/ɪɡ.[*zæm].[pəl]/",
            "test": "/[*tɛst]/"
        };
        
        if (dict[w]) return dict[w];
        
        // Basic heuristic phonetic replacements
        let ipa = w;
        
        // Consonant digraphs
        ipa = ipa.replace(/ph/g, 'f')
                 .replace(/sh/g, 'ʃ')
                 .replace(/ch/g, 'tʃ')
                 .replace(/th/g, 'θ') // Defaulting to voiceless th
                 .replace(/ng/g, 'ŋ')
                 .replace(/ck/g, 'k')
                 .replace(/tion/g, 'ʃən')
                 .replace(/sion/g, 'ʒən')
                 .replace(/ture/g, 'tʃər');
                 
        // Vowel approximations (highly inaccurate without a real dictionary)
        ipa = ipa.replace(/ee/g, 'i')
                 .replace(/oo/g, 'u')
                 .replace(/ea/g, 'i')
                 .replace(/ou/g, 'aʊ')
                 .replace(/ow/g, 'aʊ')
                 .replace(/ay/g, 'eɪ')
                 .replace(/ai/g, 'eɪ')
                 .replace(/oa/g, 'oʊ')
                 .replace(/oy/g, 'ɔɪ')
                 .replace(/oi/g, 'ɔɪ')
                 .replace(/a([bcdfghjklmnpqrstvwxyz])e\b/g, 'eɪ$1') // magic e
                 .replace(/i([bcdfghjklmnpqrstvwxyz])e\b/g, 'aɪ$1')
                 .replace(/o([bcdfghjklmnpqrstvwxyz])e\b/g, 'oʊ$1')
                 .replace(/u([bcdfghjklmnpqrstvwxyz])e\b/g, 'juː$1');
                 
        // Single letters
        ipa = ipa.replace(/c(?=[eiyꞮ])/g, 's')
                 .replace(/c/g, 'k')
                 .replace(/q/g, 'k')
                 .replace(/x/g, 'ks')
                 .replace(/y\b/g, 'i');
                 
        // Remove silent e at the end (if not handled above)
        ipa = ipa.replace(/e\b/g, '');
        
        // Fallback vowels
        ipa = ipa.replace(/a/g, 'æ')
                 .replace(/e/g, 'ɛ')
                 .replace(/i/g, 'ɪ')
                 .replace(/o/g, 'ɒ')
                 .replace(/u/g, 'ʌ');
                 
        // Remove duplicate consonants
        ipa = ipa.replace(/([bdfɡhjklmnpqrstvwzʃʒθðŋ])\1+/g, '$1');
        
        // Syllabification heuristic (split roughly around vowels)
        // Find vowel clusters
        const vowels = 'iɪuʊeɛəæɑɒʌɔaoyꞮ';
        const regex = new RegExp(`([^${vowels}]*)([${vowels}]+)([^${vowels}]*)`, 'g');
        
        let syllables = [];
        let match;
        while ((match = regex.exec(ipa)) !== null) {
            if (match[0].length > 0) {
                // Attach trailing consonants to the syllable, or save for the next
                syllables.push(match[0]);
            }
        }
        
        if (syllables.length === 0) syllables = [ipa];
        
        // Stress heuristic: usually primary stress on 1st syllable for nouns (2nd for verbs, hard to know here)
        // We'll default to 1st syllable for 1-2 syllable words, 2nd for 3+
        if (syllables.length > 0) {
            let primaryIndex = syllables.length > 2 ? 1 : 0;
            syllables[primaryIndex] = '*' + syllables[primaryIndex];
        }
        
        return `/[` + syllables.join('].[') + `]/`;
    }

    /**
     * Agent 2: Syllable & Stress Analyzer
     */
    function analyzeSyllables(ipaString) {
        // Extract syllables
        const cleanIpa = ipaString.replace(/\//g, '').replace(/\[|\]/g, '');
        const syllables = cleanIpa.split('.');
        
        let primaryPos = 'None';
        let secondaryPos = [];
        let structureDesc = [];
        
        const vowels = 'iɪuʊeɛəæɑɒʌɔaoyꞮ';
        
        syllables.forEach((syl, index) => {
            const pos = index + 1;
            const rank = pos === 1 ? '1st' : pos === 2 ? '2nd' : pos === 3 ? '3rd' : `${pos}th`;
            
            if (syl.includes('*')) primaryPos = rank;
            if (syl.includes('#')) secondaryPos.push(rank);
            
            // Check structure (CVC, CV, etc)
            let rawSyl = syl.replace(/[*#]/g, '');
            let struct = '';
            for (let char of rawSyl) {
                if (vowels.includes(char) || char === 'ʊ' || char === 'ɪ' || char === 'ɔ' || char === 'ː') {
                    if (struct[struct.length-1] !== 'V') struct += 'V';
                } else {
                    struct += 'C';
                }
            }
            structureDesc.push(`Syl ${pos} (${rawSyl}): ${struct}`);
        });
        
        return `Syllables: ${syllables.length}
Primary stress position: ${primaryPos}
Secondary stress positions: ${secondaryPos.length > 0 ? secondaryPos.join(', ') : 'none'}
Syllable structure: ${structureDesc.join(', ')}
Notes: Automated rule-based approximation. English phonetics are highly irregular.`;
    }

    /**
     * Agent 3: Linguistic Description Generator
     */
    function generateDescription(word, ipa, analysis) {
        const syllableMatch = analysis.match(/Syllables: (\d+)/);
        const sylCount = syllableMatch ? syllableMatch[1] : '?';
        
        const stressMatch = analysis.match(/Primary stress position: ([a-zA-Z0-9]+)/);
        const stressPos = stressMatch ? stressMatch[1] : 'unknown';
        
        let desc = `The word "${word}" consists of ${sylCount} syllables. `;
        
        if (stressPos !== 'None' && stressPos !== 'unknown') {
            desc += `The primary stress falls on the ${stressPos} syllable. `;
        }
        
        if (ipa.includes('ə')) {
            desc += `It features vowel reduction, utilizing the schwa /ə/ in unstressed positions. `;
        }
        
        if (sylCount > 1 && stressPos === '1st') {
            desc += `Stressing the first syllable is a common pattern for English nouns and adjectives. `;
        }
        
        return desc;
    }

    // Orchestrator
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const word = wordInput.value.trim();
        if (!word) return;

        // Reset UI
        errorMsg.classList.add('hidden');
        resultsGrid.classList.add('visible');
        
        [card1, card2, card3].forEach(c => {
            c.classList.remove('active', 'loading-state');
            c.classList.add('wait');
            c.querySelector('.card-body').classList.remove('loading');
        });
        
        [res1, res2, res3].forEach(r => {
            r.classList.remove('visible');
            r.innerText = '';
        });

        submitBtn.disabled = true;
        
        // Helper to simulate Agent "thinking" time
        const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

        try {
            // -- Transcription --
            submitBtn.querySelector('span').innerText = 'Generating Transcription...';
            card1.classList.remove('wait');
            card1.classList.add('active', 'loading-state');
            card1.querySelector('.card-body').classList.add('loading');
            
            await delay(600); // UI feel
            const ipa = generateIPA(word);
            
            card1.querySelector('.card-body').classList.remove('loading');
            res1.innerText = ipa;
            res1.classList.add('visible');
            
            // -- Syllable & Stress Analyzer --
            submitBtn.querySelector('span').innerText = 'Analyzing Syllables...';
            card2.classList.remove('wait');
            card2.classList.add('active', 'loading-state');
            card2.querySelector('.card-body').classList.add('loading');
            
            await delay(800); // UI feel
            const analysis = analyzeSyllables(ipa);
            
            card2.querySelector('.card-body').classList.remove('loading');
            res2.innerText = analysis;
            res2.classList.add('visible');
            
            // -- Linguistic Description --
            submitBtn.querySelector('span').innerText = 'Generating Description...';
            card3.classList.remove('wait');
            card3.classList.add('active', 'loading-state');
            card3.querySelector('.card-body').classList.add('loading');
            
            await delay(1000); // UI feel
            const description = generateDescription(word, ipa, analysis);
            
            card3.querySelector('.card-body').classList.remove('loading');
            res3.innerText = description;
            res3.classList.add('visible');

        } catch (err) {
            errorMsg.innerText = err.message;
            errorMsg.classList.remove('hidden');
        } finally {
            submitBtn.disabled = false;
            submitBtn.querySelector('span').innerText = 'Analyze';
        }
    });

    // Handle styling changes in script since we removed the API logic
    const oldSettingsBtn = document.getElementById('settings-btn');
    if(oldSettingsBtn) oldSettingsBtn.remove();
    
    // Test if Dictionary works immediately
    console.log("Local Semantic Phonology Engine Initialized.");
});
