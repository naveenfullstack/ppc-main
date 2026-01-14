import { Request, Response } from "express";
import axios from "axios";
import * as cheerio from "cheerio";

interface SimpleSEOResult {
  url: string;
  overallScore: number;
  seoScore: number;
  fcp: string;
  speedIndex: string;
  seoTitle: string;
  alertCount: number;
  scannedAt: string;
}

export const getOverallSeo = async (req: Request, res: Response) => {
  try {
    const { urls } = req.body;

    if (!urls) {
      return res.status(400).json({
        error: "Missing required field",
        required: ["urls"]
      });
    }

    // Ensure urls is an array
    const urlArray = Array.isArray(urls) ? urls : [urls];

    if (urlArray.length === 0) {
      return res.status(400).json({
        error: "At least one URL is required"
      });
    }

    if (urlArray.length > 20) {
      return res.status(400).json({
        error: "Maximum 20 URLs allowed per request"
      });
    }

    // Process URLs in parallel
    const results = await Promise.allSettled(
      urlArray.map(url => analyzeSingleUrl(url))
    );

    const seoResults: SimpleSEOResult[] = [];
    const errors: Array<{ url: string; error: string }> = [];

    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        seoResults.push(result.value);
      } else {
        errors.push({
          url: urlArray[index],
          error: result.reason?.message || 'Unknown error'
        });
      }
    });

    return res.status(200).json({
      success: true,
      totalRequested: urlArray.length,
      successful: seoResults.length,
      failed: errors.length,
      results: seoResults,
      errors: errors.length > 0 ? errors : undefined
    });
  } catch (error) {
    console.error("Error in overall SEO analysis:", error);
    return res.status(500).json({
      error: "Could not analyze SEO",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

async function analyzeSingleUrl(url: string): Promise<SimpleSEOResult> {
  // Validate URL format
  let targetUrl: string;
  try {
    const urlObj = new URL(url);
    targetUrl = urlObj.href;
  } catch {
    throw new Error(`Invalid URL format: ${url}`);
  }

  try {
    // Fetch the webpage with timing tracking
    const startTime = Date.now();
    const response = await axios.get(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br'
      },
      timeout: 20000,
      maxRedirects: 5
    });
    const loadTime = Date.now() - startTime;

    const html = response.data || '';
    const htmlLength = html.length || 0;

    // Safe cheerio loading with error handling
    let $: cheerio.CheerioAPI;
    try {
      $ = cheerio.load(html);
    } catch {
      // If HTML parsing fails, return minimal result
      throw new Error(`Failed to parse HTML: Invalid or empty content`);
    }

    // Basic Information with safe defaults
    const title = $('title').text()?.trim() || '';
    const description = $('meta[name="description"]').attr('content')?.trim() || '';
    const viewport = $('meta[name="viewport"]').attr('content')?.trim() || '';
    const canonical = $('link[rel="canonical"]').attr('href')?.trim() || '';
    const hasResponsiveMeta = viewport.includes('width=device-width') || viewport.includes('initial-scale');
    const hasMediaQueries = html.includes('@media') && (html.includes('max-width') || html.includes('min-width'));
    const hasFlexbox = html.includes('flex') || html.includes('grid');
    const mobileFriendly = hasResponsiveMeta && (hasMediaQueries || hasFlexbox);

    // Heading Structure with safe defaults
    const h1Elements = $('h1');
    const h1Text = h1Elements.map((_, el) => $(el).text()?.trim() || '').get().filter(t => t.length > 0);
    const h1Count = h1Elements.length || 0;
    const h1MatchesTitle = title && h1Text.length > 0 && h1Text.some(h1 => h1.toLowerCase() === title.toLowerCase());

    // Check proper heading hierarchy with safe handling
    let properHierarchy = h1Count === 1;
    if (properHierarchy) {
      try {
        const headings = $('h1, h2, h3, h4, h5, h6').map((_, el) => parseInt(el.tagName[1])).get();
        for (let i = 1; i < headings.length; i++) {
          if (headings[i] - headings[i - 1] > 1) {
            properHierarchy = false;
            break;
          }
        }
      } catch {
        properHierarchy = false;
      }
    }

    // Content Statistics for readability with safe defaults
    const bodyText = $('body').text() || '';
    const cleanText = bodyText.replace(/\s+/g, ' ').trim();
    const words = cleanText.split(/\s+/).filter(word => word && word.length > 0);
    const wordCount = words.length || 0;
    const sentences = cleanText.split(/[.!?]+/).filter(s => s && s.trim().length > 0).length || 1;
    const avgWordsPerSentence = wordCount / Math.max(sentences, 1);
    const totalSyllables = words.reduce((sum, word) => sum + countSyllables(word), 0);
    const avgSyllablesPerWord = wordCount > 0 ? totalSyllables / wordCount : 1;
    const readabilityScore = wordCount > 0 ? Math.max(0, Math.min(100, Math.round(
      206.835 - 1.015 * avgWordsPerSentence - 84.6 * avgSyllablesPerWord
    ))) : 0;

    // Images with safe handling
    const allImages = $('img');
    const totalImages = allImages.length || 0;
    let withAlt = 0;
    let lazyLoaded = 0;
    try {
      allImages.each((_, el) => {
        const alt = $(el).attr('alt');
        const loading = $(el).attr('loading');
        if (alt && alt.trim().length > 0) {
          withAlt++;
        }
        if (loading === 'lazy') {
          lazyLoaded++;
        }
      });
    } catch {
      // Continue with defaults if image parsing fails
    }

    // Open Graph with safe defaults
    const ogTitle = $('meta[property="og:title"]').attr('content')?.trim() || '';
    const ogDescription = $('meta[property="og:description"]').attr('content')?.trim() || '';
    const ogImage = $('meta[property="og:image"]').attr('content')?.trim() || '';

    // Resources count with safe defaults
    const resourcesCount = {
      scripts: $('script[src]').length || 0,
      stylesheets: $('link[rel="stylesheet"]').length || 0,
      images: totalImages,
      fonts: $('link[rel*="font"]').length || 0
    };
    const totalResources = resourcesCount.scripts + resourcesCount.stylesheets + resourcesCount.images;

    // Check robots.txt with safe error handling
    let hasRobotsTxt = false;
    try {
      const robotsUrl = new URL('/robots.txt', targetUrl).href;
      await axios.get(robotsUrl, {
        timeout: 3000,
        validateStatus: (status) => status === 200,
        maxRedirects: 2
      });
      hasRobotsTxt = true;
    } catch {
      hasRobotsTxt = false;
    }

    // Security with safe check
    const https = targetUrl ? targetUrl.startsWith('https://') : false;

    // Calculate alerts (issues found)
    let alertCount = 0;
    if (!title) alertCount++;
    else if (title.length < 30 || title.length > 60) alertCount++;
    if (!description) alertCount++;
    else if (description.length < 120 || description.length > 160) alertCount++;
    if (h1Count === 0) alertCount++;
    if (h1Count > 1) alertCount++;
    if (!properHierarchy) alertCount++;
    if (h1Count > 0 && !h1MatchesTitle) alertCount++;
    if (!mobileFriendly) alertCount++;
    if (totalImages > 0 && (withAlt / totalImages) < 0.95) alertCount++;
    if (wordCount < 300) alertCount++;
    if (readabilityScore < 30) alertCount++;
    if (!https) alertCount++;
    if (!canonical) alertCount++;
    if (!hasRobotsTxt) alertCount++;
    if (!ogTitle) alertCount++;
    if (!ogDescription) alertCount++;
    if (!ogImage) alertCount++;

    // Calculate SEO Score with comprehensive checks (matching detailed SEO)
    let seoScore = 100;

    // Title checks (20 points max penalty)
    if (!title) seoScore -= 20;
    else if (title.length < 30) seoScore -= 10;
    else if (title.length > 60) seoScore -= 8;

    // Description checks (15 points max penalty)
    if (!description) seoScore -= 15;
    else if (description.length < 120) seoScore -= 10;
    else if (description.length > 160) seoScore -= 8;

    // Heading checks (20 points max penalty)
    if (h1Count === 0) seoScore -= 15;
    else if (h1Count > 1) seoScore -= 10;
    if (!properHierarchy) seoScore -= 5;
    if (h1Count > 0 && !h1MatchesTitle) seoScore -= 3;

    // Mobile & UX (10 points max penalty)
    if (!mobileFriendly) seoScore -= 10;

    // Images (10 points max penalty)
    if (totalImages > 0) {
      const altCoverage = (withAlt / totalImages) * 100;
      if (altCoverage < 50) seoScore -= 10;
      else if (altCoverage < 80) seoScore -= 5;
      else if (altCoverage < 95) seoScore -= 2;
    }

    // Content quality (10 points max penalty)
    if (wordCount < 300) seoScore -= 10;
    else if (wordCount < 500) seoScore -= 5;
    if (readabilityScore < 30) seoScore -= 5;

    // Technical SEO (15 points max penalty)
    if (!https) seoScore -= 10;
    if (!canonical) seoScore -= 3;
    if (!hasRobotsTxt) seoScore -= 2;

    // Social & Metadata (10 points max penalty)
    if (!ogTitle) seoScore -= 5;
    if (!ogDescription) seoScore -= 3;
    if (!ogImage) seoScore -= 2;

    seoScore = Math.max(0, Math.min(100, seoScore));

    // Calculate Performance Score based on actual metrics (matching detailed SEO)
    let performanceScore = 100;

    // Load time scoring (30 points)
    if (loadTime > 5000) performanceScore -= 30;
    else if (loadTime > 3000) performanceScore -= 20;
    else if (loadTime > 2000) performanceScore -= 10;
    else if (loadTime > 1000) performanceScore -= 5;

    // Page size scoring (25 points)
    if (htmlLength > 500000) performanceScore -= 25;
    else if (htmlLength > 200000) performanceScore -= 15;
    else if (htmlLength > 100000) performanceScore -= 10;

    // Resources scoring (20 points)
    if (totalResources > 100) performanceScore -= 20;
    else if (totalResources > 50) performanceScore -= 10;
    else if (totalResources > 30) performanceScore -= 5;

    // Image optimization (15 points)
    if (totalImages > 0) {
      const lazyLoadPercent = (lazyLoaded / totalImages) * 100;
      if (totalImages > 30 && lazyLoadPercent < 50) performanceScore -= 15;
      else if (totalImages > 20 && lazyLoadPercent < 50) performanceScore -= 10;
    }

    // Security (10 points)
    if (!https) performanceScore -= 10;

    performanceScore = Math.max(0, Math.min(100, performanceScore));

    // Calculate overall score (matching detailed SEO: average of SEO, performance, and readability)
    const overallScore = Math.round((seoScore + performanceScore + readabilityScore) / 3);

    // Real performance metrics based on load time
    const fcp = loadTime < 1800 ? 'Good' : loadTime < 3000 ? 'Needs Improvement' : 'Poor';
    const speedIndex = `${(loadTime / 1000).toFixed(2)}s`;

    return {
      url: targetUrl,
      overallScore,
      seoScore,
      fcp,
      speedIndex,
      seoTitle: title || 'No title',
      alertCount,
      scannedAt: new Date().toISOString()
    };
  } catch (error: any) {
    // Return minimal result for failed analysis instead of throwing
    return {
      url: targetUrl,
      overallScore: 0,
      seoScore: 0,
      fcp: 'Poor',
      speedIndex: 'N/A',
      seoTitle: 'Analysis Failed',
      alertCount: 99,
      scannedAt: new Date().toISOString()
    };
  }
}

// Helper function to count syllables (simplified)
function countSyllables(word: string): number {
  word = word.toLowerCase();
  if (word.length <= 3) return 1;
  word = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '');
  word = word.replace(/^y/, '');
  const matches = word.match(/[aeiouy]{1,2}/g);
  return matches ? matches.length : 1;
}
