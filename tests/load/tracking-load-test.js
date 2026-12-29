import crypto from 'crypto';

// Configuration
const SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const TRACKING_ENDPOINT = `${SUPABASE_URL}/functions/v1/tracking`;
const API_KEY = process.env.LOAD_TEST_API_KEY || 'test_sp_api_key_123';
const SECRET_KEY = process.env.LOAD_TEST_SECRET_KEY || 'test_secret_key_abc123';

const TOTAL_EVENTS = parseInt(process.env.TOTAL_EVENTS || '1000', 10);
const BATCH_SIZE = parseInt(process.env.BATCH_SIZE || '100', 10);
const CONCURRENCY_LIMIT = parseInt(process.env.CONCURRENCY_LIMIT || '5', 10);

// Colors for console output
const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  reset: '\x1b[0m',
  cyan: '\x1b[36m'
};

// Mock Data Generators
const mockCampaigns = Array.from({ length: 5 }, () => crypto.randomUUID());
const mockDevices = Array.from({ length: 2000 }, () => crypto.randomUUID());

function generateEvent() {
  return {
    device_id: mockDevices[Math.floor(Math.random() * mockDevices.length)],
    campaign_id: mockCampaigns[Math.floor(Math.random() * mockCampaigns.length)],
    session_id: crypto.randomUUID(),
    bytes_up: Math.floor(Math.random() * 5000000), // up to 5MB
    bytes_down: Math.floor(Math.random() * 20000000), // up to 20MB
    duration_seconds: Math.floor(Math.random() * 300) + 60,
    session_start: new Date(Date.now() - 360000).toISOString(),
    session_end: new Date().toISOString(),
    gaming_platform: Math.random() > 0.8 ? 'xbox' : 'playstation'
  };
}

function generateHmacSignature(secret, message) {
  return crypto.createHmac('sha256', secret).update(message).digest('hex');
}

// Stats tracking
const stats = {
  totalRequests: 0,
  successful: 0,
  rateLimited: 0,
  errors: 0,
  latencies: []
};

async function sendBatch(batchId) {
  const events = Array.from({ length: BATCH_SIZE }, generateEvent);
  const payload = JSON.stringify({ events });
  const hmacSig = generateHmacSignature(SECRET_KEY, payload);

  const startTime = Date.now();
  
  try {
    const response = await fetch(TRACKING_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-sp-api-key': API_KEY,
        'x-hmac-sig': hmacSig
      },
      body: payload
    });

    const latency = Date.now() - startTime;
    stats.latencies.push(latency);
    stats.totalRequests++;

    if (response.ok) {
      stats.successful++;
    } else if (response.status === 429) {
      stats.rateLimited++;
    } else {
      stats.errors++;
      const text = await response.text();
      // Only log first few errors to avoid console spam
      if (stats.errors < 5) console.error(`${colors.red}Error ${response.status}: ${text}${colors.reset}`);
    }
  } catch (err) {
    stats.totalRequests++;
    stats.errors++;
    if (stats.errors < 5) console.error(`${colors.red}Fetch failed: ${err.message}${colors.reset}`);
  }
}

async function runLoadTest() {
  console.log(`${colors.cyan}=========================================`);
  console.log(`🚀 Starting Chaos Engineering Load Test`);
  console.log(`=========================================${colors.reset}`);
  console.log(`Endpoint:   ${TRACKING_ENDPOINT}`);
  console.log(`Events:     ${TOTAL_EVENTS.toLocaleString()}`);
  console.log(`Batch Size: ${BATCH_SIZE}`);
  console.log(`Requests:   ${(TOTAL_EVENTS / BATCH_SIZE).toLocaleString()}`);
  console.log(`Workers:    ${CONCURRENCY_LIMIT}\n`);

  const totalBatches = Math.ceil(TOTAL_EVENTS / BATCH_SIZE);
  const startTime = Date.now();
  
  let currentBatch = 0;
  
  // Custom concurrency queue to limit in-flight requests
  const workers = new Set();
  
  while (currentBatch < totalBatches) {
    if (workers.size < CONCURRENCY_LIMIT) {
      const p = sendBatch(currentBatch++);
      workers.add(p);
      p.finally(() => workers.delete(p));
    } else {
      await Promise.race(workers);
    }
    
    // Progress indicator
    if (currentBatch % 100 === 0) {
      process.stdout.write(`\rProgress: ${currentBatch}/${totalBatches} batches processed...`);
    }
  }

  // Wait for remaining workers
  await Promise.all(workers);
  
  const totalDuration = (Date.now() - startTime) / 1000;
  const avgLatency = stats.latencies.reduce((a, b) => a + b, 0) / (stats.latencies.length || 1);
  const maxLatency = Math.max(...stats.latencies, 0);
  const minLatency = Math.min(...stats.latencies, 0);
  const rps = (stats.totalRequests / totalDuration).toFixed(2);
  const eps = (TOTAL_EVENTS / totalDuration).toFixed(2); // Events Per Second

  console.log(`\n\n${colors.cyan}=========================================`);
  console.log(`📊 Load Test Results`);
  console.log(`=========================================${colors.reset}`);
  console.log(`Duration:       ${totalDuration.toFixed(2)} seconds`);
  console.log(`Throughput:     ${rps} Requests/sec (${eps} Events/sec)`);
  console.log(`\nLatency:`);
  console.log(`  Average:      ${avgLatency.toFixed(2)} ms`);
  console.log(`  Min:          ${minLatency} ms`);
  console.log(`  Max:          ${maxLatency} ms`);
  console.log(`\nStatus Codes:`);
  console.log(`  ${colors.green}Success (200):  ${stats.successful}${colors.reset}`);
  console.log(`  ${colors.yellow}Rate Limited:   ${stats.rateLimited}${colors.reset}`);
  console.log(`  ${colors.red}Errors (500+):  ${stats.errors}${colors.reset}`);
  console.log(`${colors.cyan}=========================================\n${colors.reset}`);
}

// Execute
runLoadTest().catch(console.error);
