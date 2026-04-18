// MAESA Engine
// Multimodal Adaptive Expression & Scoring Algorithm

const EXPRESSION_WEIGHTS = {
  happy:      [ 1.0,  0.5, -0.8],
  neutral:    [ 0.0,  0.5,  0.0],
  angry:      [-1.0,  0.8,  1.0],
  skeptical:  [-0.5,  0.2,  0.5],
  bored:      [-0.2, -1.0,  0.0],
  impressed:  [ 0.8,  1.0, -0.5]
};

const EMA_ALPHA = 0.6;
const MAX_PAUSE = 5.0; // Assume 5 seconds is massive lack of attention

// Store state vectors per session ID
const sessionStates = {};

function dotProduct(vecA, vecB) {
  return vecA[0]*vecB[0] + vecA[1]*vecB[1] + vecA[2]*vecB[2];
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function processMAESA(sessionId, contentScore, asrMetrics) {
  const { filler_rate, avg_pause, wpm, stutter_rate, repetition_rate } = asrMetrics;

  // 1. Fluency Score
  let fluencyScore = 10 * (1 - ((filler_rate * 1.5) + (avg_pause / 4)));
  fluencyScore = clamp(fluencyScore, 0, 10);

  // 2. Confidence Score
  let confidenceScore = 10 * (1 - ((stutter_rate * 2) + repetition_rate));
  confidenceScore = clamp(confidenceScore, 0, 10);

  // 3. Final Score
  // Ensure content_score is 0-10
  let finalScore = (0.5 * contentScore) + (0.3 * fluencyScore) + (0.2 * confidenceScore);
  finalScore = clamp(finalScore, 0, 10);

  // 4. Emotional State Vector [Satisfaction, Attention, Frustration]
  const satisfaction = finalScore / 10;
  const attention = clamp(1 - (avg_pause / MAX_PAUSE), 0, 1);
  const frustration = clamp(filler_rate + stutter_rate, 0, 1);
  
  const currentE = [satisfaction, attention, frustration];

  // 5. Exponential Moving Average
  if (!sessionStates[sessionId]) {
    sessionStates[sessionId] = currentE; // Initialize
  }

  const prevE = sessionStates[sessionId];
  const EMA_E = [
    (EMA_ALPHA * currentE[0]) + ((1 - EMA_ALPHA) * prevE[0]),
    (EMA_ALPHA * currentE[1]) + ((1 - EMA_ALPHA) * prevE[1]),
    (EMA_ALPHA * currentE[2]) + ((1 - EMA_ALPHA) * prevE[2])
  ];
  
  sessionStates[sessionId] = EMA_E;

  // 6. Expression Engine
  let bestExpression = 'neutral';
  let bestScore = -Infinity;

  for (const [expr, weights] of Object.entries(EXPRESSION_WEIGHTS)) {
    const score = dotProduct(EMA_E, weights);
    if (score > bestScore) {
      bestScore = score;
      bestExpression = expr;
    }
  }

  // Calculate intensity (magnitude of difference from neutral, or just raw vector magnitude bounded 0-1)
  // We'll approximate intensity based on magnitude of the Emotion vector shifting from [0, 0.5, 0]
  const dist = Math.sqrt(
    Math.pow(EMA_E[0] - 0, 2) + 
    Math.pow(EMA_E[1] - 0.5, 2) + 
    Math.pow(EMA_E[2] - 0, 2)
  );
  const intensity = clamp(dist, 0, 1);

  return {
    expression: bestExpression,
    intensity: parseFloat(intensity.toFixed(2)),
    metrics: {
      final_score: parseFloat(finalScore.toFixed(2)),
      fluency: parseFloat(fluencyScore.toFixed(2)),
      confidence: parseFloat(confidenceScore.toFixed(2))
    }
  };
}

 
