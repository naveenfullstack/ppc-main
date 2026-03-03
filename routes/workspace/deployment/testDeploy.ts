/**
 * Test script for the Amplify deployment endpoint
 * 
 * Usage:
 * 1. Update the JWT_TOKEN with a valid token
 * 2. Update the payloads as needed
 * 3. Run: ts-node testDeploy.ts
 */

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3001';
const JWT_TOKEN = 'YOUR_JWT_TOKEN_HERE';

interface DeploymentRequest {
  s3Url: string;
  appName: string;
  branchName: string;
  workspaceId?: string;
  isPrivate?: boolean;
}

interface RedeploymentRequest {
  appId: string;
  branchName: string;
  s3Url: string;
  isPrivate?: boolean;
}

interface DeploymentResponse {
  message: string;
  data: {
    appId: string;
    appName: string;
    defaultDomain: string;
    appArn: string;
    branch: {
      branchName: string;
      branchArn: string;
    };
    deployment: {
      jobId: string;
      status: string;
      jobType: string;
      startTime: string;
    };
    urls: {
      amplifyConsole: string;
      appUrl: string;
    };
  };
}

interface RedeploymentResponse {
  message: string;
  data: {
    appId: string;
    branchName: string;
    deployment: {
      jobId: string;
      status: string;
      jobType: string;
      startTime: string;
    };
    urls: {
      amplifyConsole: string;
      appUrl: string;
    };
  };
}

async function createAmplifyDeployment(payload: DeploymentRequest): Promise<void> {
  try {
    const response = await fetch(`${API_BASE_URL}/workspace/deployment/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${JWT_TOKEN}`
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const error = await response.json();
      console.error('❌ Deployment failed:', error);
      return;
    }

    const result = await response.json() as DeploymentResponse;
    
    console.log('✅ Deployment successful!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`📦 App ID: ${result.data.appId}`);
    console.log(`🏷️  App Name: ${result.data.appName}`);
    console.log(`🌐 Default Domain: ${result.data.defaultDomain}`);
    console.log(`🔗 App URL: ${result.data.urls.appUrl}`);
    console.log(`📊 Amplify Console: ${result.data.urls.amplifyConsole}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Branch Info:');
    console.log(`  └─ Name: ${result.data.branch.branchName}`);
    console.log(`  └─ ARN: ${result.data.branch.branchArn}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Deployment Info:');
    console.log(`  └─ Job ID: ${result.data.deployment.jobId}`);
    console.log(`  └─ Status: ${result.data.deployment.status}`);
    console.log(`  └─ Job Type: ${result.data.deployment.jobType}`);
    console.log(`  └─ Start Time: ${result.data.deployment.startTime}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('\n💡 Next steps:');
    console.log('1. Monitor deployment progress in the Amplify Console');
    console.log('2. Wait for deployment to complete (usually 2-5 minutes)');
    console.log('3. Visit your app URL once deployment is successful');
    
  } catch (error) {
    console.error('❌ Request failed:', error);
  }
}

async function redeployAmplifyApp(payload: RedeploymentRequest): Promise<void> {
  try {
    const response = await fetch(`${API_BASE_URL}/workspace/deployment/redeploy`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${JWT_TOKEN}`
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const error = await response.json();
      console.error('❌ Redeployment failed:', error);
      return;
    }

    const result = await response.json() as RedeploymentResponse;
    
    console.log('✅ Redeployment successful!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`📦 App ID: ${result.data.appId}`);
    console.log(`🌿 Branch: ${result.data.branchName}`);
    console.log(`🔗 App URL: ${result.data.urls.appUrl}`);
    console.log(`📊 Amplify Console: ${result.data.urls.amplifyConsole}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Deployment Info:');
    console.log(`  └─ Job ID: ${result.data.deployment.jobId}`);
    console.log(`  └─ Status: ${result.data.deployment.status}`);
    console.log(`  └─ Job Type: ${result.data.deployment.jobType}`);
    console.log(`  └─ Start Time: ${result.data.deployment.startTime}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('\n💡 Next steps:');
    console.log('1. Monitor deployment progress in the Amplify Console');
    console.log('2. Wait for deployment to complete (usually 2-5 minutes)');
    console.log('3. Visit your app URL to see the updated version');
    
  } catch (error) {
    console.error('❌ Request failed:', error);
  }
}

// Example usage for creating a new app
const deploymentPayload: DeploymentRequest = {
  s3Url: 'deployments/example-app/build', // Just the path, not the full S3 URL
  appName: 'pepcut-example-app',
  branchName: 'main',
  workspaceId: 'ws_example_123', // Optional
  isPrivate: false // Optional: true for private bucket, false or omit for public bucket
};

// Example usage for redeploying an existing app
const redeploymentPayload: RedeploymentRequest = {
  appId: 'd1a2b3c4d5e6', // The Amplify app ID from the create response
  branchName: 'main',
  s3Url: 'deployments/example-app/build-v2', // Updated build path
  isPrivate: false
};

// Uncomment one of the following to run:

// Run the initial deployment
console.log('🚀 Starting Amplify deployment...');
console.log('Payload:', JSON.stringify(deploymentPayload, null, 2));
console.log('');
createAmplifyDeployment(deploymentPayload);

// OR run a redeployment (comment out the above and uncomment below)
// console.log('🔄 Starting Amplify redeployment...');
// console.log('Payload:', JSON.stringify(redeploymentPayload, null, 2));
// console.log('');
// redeployAmplifyApp(redeploymentPayload);
