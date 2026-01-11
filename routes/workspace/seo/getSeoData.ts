import { Request, Response } from "express";
import axios from "axios";
import * as cheerio from "cheerio";

interface SEOResponse {
    url: string;
    scannedAt: string;
    overallScore: number;
    scoringBreakdown: {
        seo: {
            score: number;
            maxScore: number;
            percentage: string;
            categories: Array<{
                name: string;
                pointsEarned: number;
                pointsPossible: number;
                pointsLost: number;
                status: 'good' | 'warning' | 'critical';
                issues: string[];
                recommendations: string[];
            }>;
        };
        performance: {
            score: number;
            maxScore: number;
            percentage: string;
            categories: Array<{
                name: string;
                pointsEarned: number;
                pointsPossible: number;
                pointsLost: number;
                status: 'good' | 'warning' | 'critical';
                issues: string[];
                recommendations: string[];
            }>;
        };
        content: {
            score: number;
            maxScore: number;
            percentage: string;
            issues: string[];
            recommendations: string[];
        };
    };
    performance: {
        score: number;
        fcp: string;
        speedIndex: string;
        loadTime: string;
        pageSize: string;
        resourcesCount: {
            scripts: number;
            stylesheets: number;
            images: number;
            fonts: number;
        };
    };
    seoScore: number;
    basicInformation: {
        title: string;
        titleLength: number;
        description: string;
        descriptionLength: number;
        charset: string;
        language: string;
        mobileFriendly: boolean;
        favicon: string;
        canonical: string;
        robots: string;
        author: string;
        keywords: string;
    };
    headingStructure: {
        h1Count: number;
        h1Text: string[];
        h1MatchesTitle: boolean;
        h2Count: number;
        h3Count: number;
        h4Count: number;
        h5Count: number;
        h6Count: number;
        properHierarchy: boolean;
    };
    contentStatistics: {
        wordCount: number;
        paragraphs: number;
        readabilityScore: number;
        textHtmlRatio: string;
        avgWordsPerSentence: number;
        avgSyllablesPerWord: number;
    };
    linksAnalysis: {
        totalLinks: number;
        internalLinks: number;
        externalLinks: number;
        nofollowLinks: number;
        brokenLinks: string[];
        externalDomains: string[];
    };
    imagesAnalysis: {
        totalImages: number;
        withAlt: number;
        missingAlt: number;
        missingAltPercent: string;
        missingAltImages: string[];
        withTitle: number;
        lazyLoaded: number;
    };
    topKeywords: Array<{
        keyword: string;
        count: number;
        density: string;
    }>;
    openGraphTags: {
        ogTitle: string;
        ogDescription: string;
        ogImage: string;
        ogType: string;
        ogSite: string;
        ogUrl: string;
        ogLocale: string;
    };
    twitterCard: {
        cardType: string;
        site: string;
        title: string;
        image: string;
        description: string;
        creator: string;
    };
    structuredData: {
        hasJsonLd: boolean;
        schemas: string[];
        count: number;
    };
    securityHeaders: {
        https: boolean;
        hsts: boolean;
        xFrameOptions: boolean;
        xContentTypeOptions: boolean;
        csp: boolean;
    };
    technicalSEO: {
        hasRobotsTxt: boolean;
        hasSitemap: boolean;
        hasHreflang: boolean;
        hreflangTags: string[];
        hasAmpVersion: boolean;
        viewport: string;
        doctype: string;
    };
    socialMedia: {
        facebook: string;
        twitter: string;
        instagram: string;
        linkedin: string;
        youtube: string;
    };
    accessibility: {
        hasAriaLabels: boolean;
        ariaLabelCount: number;
        hasLangAttribute: boolean;
        skipLinks: number;
    };
    multimedia: {
        videos: number;
        audios: number;
        iframes: number;
        svgs: number;
    };
}

export const getSeoData = async (req: Request, res: Response) => {
    try {
        const { url } = req.body;

        if (!url) {
            return res.status(400).json({
                error: "Missing required field",
                required: ["url"]
            });
        }

        // Validate URL format
        let targetUrl: string;
        try {
            const urlObj = new URL(url);
            targetUrl = urlObj.href;
        } catch {
            return res.status(400).json({ error: "Invalid URL format" });
        }

        // Fetch the webpage with timing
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

        const html = response.data;
        const headers = response.headers;
        const $ = cheerio.load(html);

        // Basic Information
        const title = $('title').text().trim() || '';
        const description = $('meta[name="description"]').attr('content') || '';
        const charset = $('meta[charset]').attr('charset') || $('meta[http-equiv="Content-Type"]').attr('content')?.match(/charset=([^;]+)/)?.[1] || 'UTF-8';
        const language = $('html').attr('lang') || 'en';
        const viewport = $('meta[name="viewport"]').attr('content') || '';
        const hasResponsiveMeta = viewport.includes('width=device-width') || viewport.includes('initial-scale');
        const hasMediaQueries = html.includes('@media') && (html.includes('max-width') || html.includes('min-width'));
        const hasFlexbox = html.includes('flex') || html.includes('grid');
        const mobileFriendly = hasResponsiveMeta && (hasMediaQueries || hasFlexbox);
        const favicon = $('link[rel="icon"]').attr('href') || $('link[rel="shortcut icon"]').attr('href') || '';
        const canonical = $('link[rel="canonical"]').attr('href') || '';
        const robots = $('meta[name="robots"]').attr('content') || '';
        const author = $('meta[name="author"]').attr('content') || '';
        const keywords = $('meta[name="keywords"]').attr('content') || '';
        const doctype = html.match(/<!DOCTYPE[^>]*>/i)?.[0] || 'Not found';

        // Heading Structure
        const h1Elements = $('h1');
        const h1Text = h1Elements.map((_, el) => $(el).text().trim()).get();
        const h1Count = h1Elements.length;
        const h2Count = $('h2').length;
        const h3Count = $('h3').length;
        const h4Count = $('h4').length;
        const h5Count = $('h5').length;
        const h6Count = $('h6').length;
        const h1MatchesTitle = h1Text.some(h1 => h1.toLowerCase() === title.toLowerCase());

        // Check proper heading hierarchy - should have exactly 1 H1, and headings should not skip levels
        let properHierarchy = h1Count === 1;
        if (properHierarchy) {
            // Check if headings follow proper order (no skipped levels)
            const headings = $('h1, h2, h3, h4, h5, h6').map((_, el) => parseInt(el.tagName[1])).get();
            for (let i = 1; i < headings.length; i++) {
                if (headings[i] - headings[i - 1] > 1) {
                    properHierarchy = false;
                    break;
                }
            }
        }

        // Content Statistics
        const bodyText = $('body').text();
        const cleanText = bodyText.replace(/\s+/g, ' ').trim();
        const words = cleanText.split(/\s+/).filter(word => word.length > 0);
        const wordCount = words.length;
        const paragraphs = $('p').length;
        const htmlLength = html.length;
        const textLength = cleanText.length;
        const textHtmlRatio = ((textLength / htmlLength) * 100).toFixed(2) + '%';

        // Simple readability score (Flesch Reading Ease approximation)
        const sentences = cleanText.split(/[.!?]+/).filter(s => s.trim().length > 0).length;
        const avgWordsPerSentence = wordCount / (sentences || 1);
        const totalSyllables = words.reduce((sum, word) => sum + countSyllables(word), 0);
        const avgSyllablesPerWord = totalSyllables / (wordCount || 1);
        const readabilityScore = Math.max(0, Math.min(100, Math.round(
            206.835 - 1.015 * avgWordsPerSentence - 84.6 * avgSyllablesPerWord
        )));

        // Links Analysis
        const allLinks = $('a[href]');
        const baseUrl = new URL(targetUrl);
        let internalLinks = 0;
        let externalLinks = 0;
        let nofollowLinks = 0;
        const externalDomains = new Set<string>();
        const brokenLinks: string[] = [];

        allLinks.each((_, el) => {
            const href = $(el).attr('href') || '';
            const rel = $(el).attr('rel') || '';

            if (rel.includes('nofollow')) nofollowLinks++;

            // Check for broken links (empty or just #)
            if (!href || href === '#' || href === 'javascript:void(0)' || href === 'javascript:;') {
                brokenLinks.push(href || 'empty');
            }

            try {
                const linkUrl = new URL(href, targetUrl);
                if (linkUrl.hostname === baseUrl.hostname) {
                    internalLinks++;
                } else {
                    externalLinks++;
                    externalDomains.add(linkUrl.hostname);
                }
            } catch {
                // Relative or invalid URL, count as internal
                if (href.startsWith('/') || !href.startsWith('http')) {
                    internalLinks++;
                }
            }
        });

        // Images Analysis
        const allImages = $('img');
        const missingAltImages: string[] = [];
        let withAlt = 0;
        let withTitle = 0;
        let lazyLoaded = 0;

        allImages.each((_, el) => {
            const alt = $(el).attr('alt');
            const title = $(el).attr('title');
            const loading = $(el).attr('loading');
            const src = $(el).attr('src') || '';

            if (alt && alt.trim().length > 0) {
                withAlt++;
            } else {
                missingAltImages.push(src);
            }

            if (title && title.trim().length > 0) {
                withTitle++;
            }

            if (loading === 'lazy') {
                lazyLoaded++;
            }
        });

        const totalImages = allImages.length;
        const missingAlt = totalImages - withAlt;
        const missingAltPercent = totalImages > 0 ? ((missingAlt / totalImages) * 100).toFixed(2) + '%' : '0%';

        // Top Keywords by Density with improved filtering
        const stopWords = new Set(['the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i', 'it', 'for', 'not', 'on', 'with', 'he', 'as', 'you', 'do', 'at', 'this', 'but', 'his', 'by', 'from', 'they', 'we', 'say', 'her', 'she', 'or', 'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their', 'is', 'are', 'was', 'were', 'can', 'could', 'should', 'may', 'might', 'must', 'shall', 'will', 'would', 'about', 'after', 'before', 'between', 'into', 'through', 'during', 'also', 'than', 'then', 'these', 'those', 'such', 'some', 'other', 'only', 'own', 'same', 'so', 'than', 'too', 'very', 'just', 'where', 'when', 'why', 'how', 'what', 'which', 'who', 'whom']);
        const wordFrequency = new Map<string, number>();
        const titleWords = new Set(title.toLowerCase().split(/\s+/).map(w => w.replace(/[^a-z0-9]/g, '')).filter(w => w.length > 2));
        const h1Words = new Set(h1Text.join(' ').toLowerCase().split(/\s+/).map(w => w.replace(/[^a-z0-9]/g, '')).filter(w => w.length > 2));

        words.forEach(word => {
            const lowerWord = word.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (lowerWord.length > 2 && !stopWords.has(lowerWord) && !/^\d+$/.test(lowerWord)) {
                let weight = 1;
                // Give higher weight to words in title and H1
                if (titleWords.has(lowerWord)) weight += 2;
                if (h1Words.has(lowerWord)) weight += 1.5;
                wordFrequency.set(lowerWord, (wordFrequency.get(lowerWord) || 0) + weight);
            }
        });

        const topKeywords = Array.from(wordFrequency.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([keyword, count]) => ({
                keyword,
                count: Math.round(count),
                density: ((count / wordCount) * 100).toFixed(2) + '%'
            }));

        // Open Graph Tags
        const openGraphTags = {
            ogTitle: $('meta[property="og:title"]').attr('content') || '',
            ogDescription: $('meta[property="og:description"]').attr('content') || '',
            ogImage: $('meta[property="og:image"]').attr('content') || '',
            ogType: $('meta[property="og:type"]').attr('content') || '',
            ogSite: $('meta[property="og:site_name"]').attr('content') || '',
            ogUrl: $('meta[property="og:url"]').attr('content') || '',
            ogLocale: $('meta[property="og:locale"]').attr('content') || ''
        };

        // Twitter Card
        const twitterCard = {
            cardType: $('meta[name="twitter:card"]').attr('content') || '',
            site: $('meta[name="twitter:site"]').attr('content') || '',
            title: $('meta[name="twitter:title"]').attr('content') || '',
            image: $('meta[name="twitter:image"]').attr('content') || '',
            description: $('meta[name="twitter:description"]').attr('content') || '',
            creator: $('meta[name="twitter:creator"]').attr('content') || ''
        };

        // Structured Data (JSON-LD and Microdata)
        const jsonLdScripts = $('script[type="application/ld+json"]');
        const schemas: string[] = [];
        jsonLdScripts.each((_, el) => {
            try {
                const content = $(el).html() || '';
                const data = JSON.parse(content);
                if (data['@type']) {
                    const types = Array.isArray(data['@type']) ? data['@type'] : [data['@type']];
                    types.forEach(type => {
                        if (!schemas.includes(type)) {
                            schemas.push(type);
                        }
                    });
                } else if (data['@graph']) {
                    // Handle @graph structure
                    data['@graph'].forEach((item: any) => {
                        if (item['@type']) {
                            const types = Array.isArray(item['@type']) ? item['@type'] : [item['@type']];
                            types.forEach(type => {
                                if (!schemas.includes(type)) {
                                    schemas.push(type);
                                }
                            });
                        }
                    });
                }
            } catch {
                // Invalid JSON-LD
            }
        });
        
        // Also check for microdata
        const microdataItems = $('[itemtype]');
        microdataItems.each((_, el) => {
            const itemtype = $(el).attr('itemtype') || '';
            if (itemtype) {
                const schemaName = itemtype.split('/').pop() || itemtype;
                if (!schemas.includes(schemaName)) {
                    schemas.push(`${schemaName} (microdata)`);
                }
            }
        });

        const structuredData = {
            hasJsonLd: jsonLdScripts.length > 0,
            schemas,
            count: schemas.length
        };

        // Technical SEO - Check robots.txt and sitemap
        let hasRobotsTxt = false;
        let robotsTxtContent = '';
        try {
            const robotsUrl = new URL('/robots.txt', targetUrl).href;
            const robotsResponse = await axios.get(robotsUrl, {
                timeout: 5000,
                validateStatus: (status) => status === 200
            });
            hasRobotsTxt = true;
            robotsTxtContent = robotsResponse.data;
        } catch {
            hasRobotsTxt = false;
        }

        const hasSitemapInRobots = robotsTxtContent.toLowerCase().includes('sitemap:');
        const hasSitemapInPage = $('link[rel="sitemap"]').length > 0 || html.toLowerCase().includes('sitemap.xml');
        
        const hreflangTags = $('link[rel="alternate"][hreflang]').map((_, el) => $(el).attr('hreflang') || '').get();
        const hasAmpVersion = $('link[rel="amphtml"]').length > 0;

        const technicalSEO = {
            hasRobotsTxt,
            hasSitemap: hasSitemapInRobots || hasSitemapInPage,
            hasHreflang: hreflangTags.length > 0,
            hreflangTags,
            hasAmpVersion,
            viewport,
            doctype
        };

        // Social Media Links
        const socialMedia = {
            facebook: $('a[href*="facebook.com"]').attr('href') || '',
            twitter: $('a[href*="twitter.com"], a[href*="x.com"]').attr('href') || '',
            instagram: $('a[href*="instagram.com"]').attr('href') || '',
            linkedin: $('a[href*="linkedin.com"]').attr('href') || '',
            youtube: $('a[href*="youtube.com"]').attr('href') || ''
        };

        // Accessibility
        const ariaLabels = $('[aria-label], [aria-labelledby]');
        const skipLinks = $('a[href^="#"]').filter((_, el) => {
            const text = $(el).text().toLowerCase();
            return text.includes('skip') || text.includes('jump');
        }).length;

        const accessibility = {
            hasAriaLabels: ariaLabels.length > 0,
            ariaLabelCount: ariaLabels.length,
            hasLangAttribute: !!$('html').attr('lang'),
            skipLinks
        };

        // Multimedia
        const multimedia = {
            videos: $('video').length,
            audios: $('audio').length,
            iframes: $('iframe').length,
            svgs: $('svg').length
        };

        // Resources Count
        const resourcesCount = {
            scripts: $('script[src]').length,
            stylesheets: $('link[rel="stylesheet"]').length,
            images: totalImages,
            fonts: $('link[rel*="font"]').length
        };

        const pageSize = (html.length / 1024).toFixed(2) + ' KB';

        // Security Headers
        const securityHeaders = {
            https: targetUrl.startsWith('https://'),
            hsts: !!headers['strict-transport-security'],
            xFrameOptions: !!headers['x-frame-options'],
            xContentTypeOptions: !!headers['x-content-type-options'],
            csp: !!headers['content-security-policy']
        };

        // Calculate SEO Score with comprehensive checks
        let seoScore = 100;
        const seoCategories: Array<{
            name: string;
            pointsEarned: number;
            pointsPossible: number;
            pointsLost: number;
            status: 'good' | 'warning' | 'critical';
            issues: string[];
            recommendations: string[];
        }> = [];
        
        // Title checks (20 points max penalty)
        const titleIssues: string[] = [];
        const titleRecommendations: string[] = [];
        let titleLoss = 0;
        if (!title) {
            titleLoss = 20;
            titleIssues.push('No title tag found');
            titleRecommendations.push('Add a descriptive title tag (30-60 characters)');
            seoScore -= 20;
        } else if (title.length < 30) {
            titleLoss = 10;
            titleIssues.push(`Title too short (${title.length} characters)`);
            titleRecommendations.push('Expand title to 30-60 characters for better SEO');
            seoScore -= 10;
        } else if (title.length > 60) {
            titleLoss = 8;
            titleIssues.push(`Title too long (${title.length} characters)`);
            titleRecommendations.push('Shorten title to 30-60 characters to avoid truncation in search results');
            seoScore -= 8;
        }
        seoCategories.push({
            name: 'Title Tag',
            pointsEarned: 20 - titleLoss,
            pointsPossible: 20,
            pointsLost: titleLoss,
            status: titleLoss === 0 ? 'good' : titleLoss > 10 ? 'critical' : 'warning',
            issues: titleIssues,
            recommendations: titleRecommendations
        });
        
        // Description checks (15 points max penalty)
        const descIssues: string[] = [];
        const descRecommendations: string[] = [];
        let descLoss = 0;
        if (!description) {
            descLoss = 15;
            descIssues.push('No meta description found');
            descRecommendations.push('Add a compelling meta description (120-160 characters)');
            seoScore -= 15;
        } else if (description.length < 120) {
            descLoss = 10;
            descIssues.push(`Description too short (${description.length} characters)`);
            descRecommendations.push('Expand description to 120-160 characters for better click-through rates');
            seoScore -= 10;
        } else if (description.length > 160) {
            descLoss = 8;
            descIssues.push(`Description too long (${description.length} characters)`);
            descRecommendations.push('Shorten description to 120-160 characters to avoid truncation');
            seoScore -= 8;
        }
        seoCategories.push({
            name: 'Meta Description',
            pointsEarned: 15 - descLoss,
            pointsPossible: 15,
            pointsLost: descLoss,
            status: descLoss === 0 ? 'good' : descLoss > 10 ? 'critical' : 'warning',
            issues: descIssues,
            recommendations: descRecommendations
        });
        
        // Heading checks (20 points max penalty)
        const headingIssues: string[] = [];
        const headingRecommendations: string[] = [];
        let headingLoss = 0;
        if (h1Count === 0) {
            headingLoss = 15;
            headingIssues.push('No H1 heading found');
            headingRecommendations.push('Add exactly one H1 heading that describes the page content');
            seoScore -= 15;
        } else if (h1Count > 1) {
            headingLoss = 10;
            headingIssues.push(`Multiple H1 headings found (${h1Count})`);
            headingRecommendations.push('Use only one H1 heading per page for better SEO');
            seoScore -= 10;
        }
        if (!properHierarchy) {
            headingLoss += 5;
            headingIssues.push('Heading hierarchy is broken (skipped levels)');
            headingRecommendations.push('Follow proper heading order (H1→H2→H3) without skipping levels');
            seoScore -= 5;
        }
        if (h1Count > 0 && !h1MatchesTitle) {
            headingLoss += 3;
            headingIssues.push('H1 does not match title tag');
            headingRecommendations.push('Make H1 heading similar to title tag for consistency');
            seoScore -= 3;
        }
        seoCategories.push({
            name: 'Heading Structure',
            pointsEarned: 20 - headingLoss,
            pointsPossible: 20,
            pointsLost: headingLoss,
            status: headingLoss === 0 ? 'good' : headingLoss > 10 ? 'critical' : 'warning',
            issues: headingIssues,
            recommendations: headingRecommendations
        });
        
        // Mobile & UX (10 points max penalty)
        const mobileIssues: string[] = [];
        const mobileRecommendations: string[] = [];
        let mobileLoss = 0;
        if (!mobileFriendly) {
            mobileLoss = 10;
            mobileIssues.push('Page is not mobile-friendly');
            mobileRecommendations.push('Add viewport meta tag and use responsive design (media queries, flexbox/grid)');
            seoScore -= 10;
        }
        seoCategories.push({
            name: 'Mobile Friendliness',
            pointsEarned: 10 - mobileLoss,
            pointsPossible: 10,
            pointsLost: mobileLoss,
            status: mobileLoss === 0 ? 'good' : 'critical',
            issues: mobileIssues,
            recommendations: mobileRecommendations
        });
        
        // Images (10 points max penalty)
        const imageIssues: string[] = [];
        const imageRecommendations: string[] = [];
        let imageLoss = 0;
        if (totalImages > 0) {
            const altCoverage = (withAlt / totalImages) * 100;
            if (altCoverage < 50) {
                imageLoss = 10;
                imageIssues.push(`Only ${altCoverage.toFixed(0)}% of images have alt text`);
                imageRecommendations.push('Add descriptive alt text to all images for accessibility and SEO');
                seoScore -= 10;
            } else if (altCoverage < 80) {
                imageLoss = 5;
                imageIssues.push(`${altCoverage.toFixed(0)}% of images have alt text`);
                imageRecommendations.push('Add alt text to remaining images (aim for 100% coverage)');
                seoScore -= 5;
            } else if (altCoverage < 95) {
                imageLoss = 2;
                imageIssues.push(`${altCoverage.toFixed(0)}% of images have alt text`);
                imageRecommendations.push('Add alt text to the few remaining images');
                seoScore -= 2;
            }
        }
        seoCategories.push({
            name: 'Image Optimization',
            pointsEarned: 10 - imageLoss,
            pointsPossible: 10,
            pointsLost: imageLoss,
            status: imageLoss === 0 ? 'good' : imageLoss > 5 ? 'critical' : 'warning',
            issues: imageIssues,
            recommendations: imageRecommendations
        });
        
        // Content quality (10 points max penalty)
        const contentIssues: string[] = [];
        const contentRecommendations: string[] = [];
        let contentLoss = 0;
        if (wordCount < 300) {
            contentLoss = 10;
            contentIssues.push(`Low word count (${wordCount} words)`);
            contentRecommendations.push('Add more quality content (aim for 500+ words for better SEO)');
            seoScore -= 10;
        } else if (wordCount < 500) {
            contentLoss = 5;
            contentIssues.push(`Word count could be improved (${wordCount} words)`);
            contentRecommendations.push('Consider expanding content to 500+ words');
            seoScore -= 5;
        }
        if (readabilityScore < 30) {
            contentLoss += 5;
            contentIssues.push(`Poor readability score (${readabilityScore}/100)`);
            contentRecommendations.push('Simplify sentences and use shorter words for better readability');
            seoScore -= 5;
        }
        seoCategories.push({
            name: 'Content Quality',
            pointsEarned: 10 - contentLoss,
            pointsPossible: 10,
            pointsLost: contentLoss,
            status: contentLoss === 0 ? 'good' : contentLoss >= 10 ? 'critical' : 'warning',
            issues: contentIssues,
            recommendations: contentRecommendations
        });
        
        // Technical SEO (15 points max penalty)
        const technicalIssues: string[] = [];
        const technicalRecommendations: string[] = [];
        let technicalLoss = 0;
        if (!securityHeaders.https) {
            technicalLoss = 10;
            technicalIssues.push('Not using HTTPS');
            technicalRecommendations.push('Install SSL certificate and migrate to HTTPS for security and SEO');
            seoScore -= 10;
        }
        if (!canonical) {
            technicalLoss += 3;
            technicalIssues.push('No canonical URL specified');
            technicalRecommendations.push('Add canonical link tag to prevent duplicate content issues');
            seoScore -= 3;
        }
        if (!hasRobotsTxt) {
            technicalLoss += 2;
            technicalIssues.push('No robots.txt file found');
            technicalRecommendations.push('Create robots.txt file to guide search engine crawlers');
            seoScore -= 2;
        }
        seoCategories.push({
            name: 'Technical SEO',
            pointsEarned: 15 - technicalLoss,
            pointsPossible: 15,
            pointsLost: technicalLoss,
            status: technicalLoss === 0 ? 'good' : technicalLoss > 10 ? 'critical' : 'warning',
            issues: technicalIssues,
            recommendations: technicalRecommendations
        });
        
        // Social & Metadata (10 points max penalty)
        const socialIssues: string[] = [];
        const socialRecommendations: string[] = [];
        let socialLoss = 0;
        if (!openGraphTags.ogTitle) {
            socialLoss = 5;
            socialIssues.push('Missing Open Graph title');
            socialRecommendations.push('Add og:title meta tag for better social media sharing');
            seoScore -= 5;
        }
        if (!openGraphTags.ogDescription) {
            socialLoss += 3;
            socialIssues.push('Missing Open Graph description');
            socialRecommendations.push('Add og:description meta tag for social previews');
            seoScore -= 3;
        }
        if (!openGraphTags.ogImage) {
            socialLoss += 2;
            socialIssues.push('Missing Open Graph image');
            socialRecommendations.push('Add og:image meta tag with preview image (1200x630px recommended)');
            seoScore -= 2;
        }
        seoCategories.push({
            name: 'Social Media Tags',
            pointsEarned: 10 - socialLoss,
            pointsPossible: 10,
            pointsLost: socialLoss,
            status: socialLoss === 0 ? 'good' : socialLoss > 5 ? 'warning' : 'good',
            issues: socialIssues,
            recommendations: socialRecommendations
        });
        
        seoScore = Math.max(0, Math.min(100, seoScore));

        // Calculate Performance Score based on actual metrics
        let performanceScore = 100;
        const performanceCategories: Array<{
            name: string;
            pointsEarned: number;
            pointsPossible: number;
            pointsLost: number;
            status: 'good' | 'warning' | 'critical';
            issues: string[];
            recommendations: string[];
        }> = [];
        
        // Load time scoring (30 points)
        const loadIssues: string[] = [];
        const loadRecommendations: string[] = [];
        let loadLoss = 0;
        if (loadTime > 5000) {
            loadLoss = 30;
            loadIssues.push(`Very slow load time (${loadTime}ms)`);
            loadRecommendations.push('Optimize server response time, enable caching, use CDN');
            performanceScore -= 30;
        } else if (loadTime > 3000) {
            loadLoss = 20;
            loadIssues.push(`Slow load time (${loadTime}ms)`);
            loadRecommendations.push('Enable compression, optimize images, minify CSS/JS');
            performanceScore -= 20;
        } else if (loadTime > 2000) {
            loadLoss = 10;
            loadIssues.push(`Moderate load time (${loadTime}ms)`);
            loadRecommendations.push('Consider further optimizations for faster loading');
            performanceScore -= 10;
        } else if (loadTime > 1000) {
            loadLoss = 5;
            loadIssues.push(`Good load time, can be improved (${loadTime}ms)`);
            loadRecommendations.push('Fine-tune caching and compression for sub-1s load time');
            performanceScore -= 5;
        }
        performanceCategories.push({
            name: 'Load Time',
            pointsEarned: 30 - loadLoss,
            pointsPossible: 30,
            pointsLost: loadLoss,
            status: loadLoss === 0 ? 'good' : loadLoss > 20 ? 'critical' : 'warning',
            issues: loadIssues,
            recommendations: loadRecommendations
        });
        
        // Page size scoring (25 points)
        const sizeIssues: string[] = [];
        const sizeRecommendations: string[] = [];
        let sizeLoss = 0;
        if (htmlLength > 500000) {
            sizeLoss = 25;
            sizeIssues.push(`Very large page size (${(htmlLength / 1024).toFixed(0)}KB)`);
            sizeRecommendations.push('Significantly reduce HTML size, remove unused code, enable compression');
            performanceScore -= 25;
        } else if (htmlLength > 200000) {
            sizeLoss = 15;
            sizeIssues.push(`Large page size (${(htmlLength / 1024).toFixed(0)}KB)`);
            sizeRecommendations.push('Optimize HTML size, minify code, lazy load content');
            performanceScore -= 15;
        } else if (htmlLength > 100000) {
            sizeLoss = 10;
            sizeIssues.push(`Moderate page size (${(htmlLength / 1024).toFixed(0)}KB)`);
            sizeRecommendations.push('Consider optimizing HTML size for better performance');
            performanceScore -= 10;
        }
        performanceCategories.push({
            name: 'Page Size',
            pointsEarned: 25 - sizeLoss,
            pointsPossible: 25,
            pointsLost: sizeLoss,
            status: sizeLoss === 0 ? 'good' : sizeLoss > 15 ? 'critical' : 'warning',
            issues: sizeIssues,
            recommendations: sizeRecommendations
        });
        
        // Resources scoring (20 points)
        const totalResources = resourcesCount.scripts + resourcesCount.stylesheets + resourcesCount.images;
        const resourceIssues: string[] = [];
        const resourceRecommendations: string[] = [];
        let resourceLoss = 0;
        if (totalResources > 100) {
            resourceLoss = 20;
            resourceIssues.push(`Too many resources (${totalResources} files)`);
            resourceRecommendations.push('Combine files, use sprite sheets, implement lazy loading');
            performanceScore -= 20;
        } else if (totalResources > 50) {
            resourceLoss = 10;
            resourceIssues.push(`High resource count (${totalResources} files)`);
            resourceRecommendations.push('Reduce number of HTTP requests by combining resources');
            performanceScore -= 10;
        } else if (totalResources > 30) {
            resourceLoss = 5;
            resourceIssues.push(`Moderate resource count (${totalResources} files)`);
            resourceRecommendations.push('Consider combining some resources for fewer HTTP requests');
            performanceScore -= 5;
        }
        performanceCategories.push({
            name: 'Resource Count',
            pointsEarned: 20 - resourceLoss,
            pointsPossible: 20,
            pointsLost: resourceLoss,
            status: resourceLoss === 0 ? 'good' : resourceLoss > 10 ? 'critical' : 'warning',
            issues: resourceIssues,
            recommendations: resourceRecommendations
        });
        
        // Image optimization (15 points)
        const lazyIssues: string[] = [];
        const lazyRecommendations: string[] = [];
        let lazyLoss = 0;
        if (totalImages > 0) {
            const lazyLoadPercent = (lazyLoaded / totalImages) * 100;
            if (totalImages > 30 && lazyLoadPercent < 50) {
                lazyLoss = 15;
                lazyIssues.push(`Many images (${totalImages}) without lazy loading (${lazyLoadPercent.toFixed(0)}%)`);
                lazyRecommendations.push('Implement lazy loading for images using loading="lazy" attribute');
                performanceScore -= 15;
            } else if (totalImages > 20 && lazyLoadPercent < 50) {
                lazyLoss = 10;
                lazyIssues.push(`Multiple images without lazy loading (${lazyLoadPercent.toFixed(0)}%)`);
                lazyRecommendations.push('Add lazy loading to below-the-fold images');
                performanceScore -= 10;
            }
        }
        performanceCategories.push({
            name: 'Image Lazy Loading',
            pointsEarned: 15 - lazyLoss,
            pointsPossible: 15,
            pointsLost: lazyLoss,
            status: lazyLoss === 0 ? 'good' : lazyLoss > 10 ? 'critical' : 'warning',
            issues: lazyIssues,
            recommendations: lazyRecommendations
        });
        
        // Security (10 points)
        const securityIssues: string[] = [];
        const securityRecommendations: string[] = [];
        let securityLoss = 0;
        if (!securityHeaders.https) {
            securityLoss = 10;
            securityIssues.push('Not using HTTPS');
            securityRecommendations.push('Migrate to HTTPS for security and better performance (HTTP/2)');
            performanceScore -= 10;
        }
        performanceCategories.push({
            name: 'Security',
            pointsEarned: 10 - securityLoss,
            pointsPossible: 10,
            pointsLost: securityLoss,
            status: securityLoss === 0 ? 'good' : 'critical',
            issues: securityIssues,
            recommendations: securityRecommendations
        });
        
        performanceScore = Math.max(0, Math.min(100, performanceScore));

        // Calculate Overall Score
        const overallScore = Math.round((seoScore + performanceScore + readabilityScore) / 3);

        // Content readability breakdown
        const contentBreakdownIssues: string[] = [];
        const contentBreakdownRecommendations: string[] = [];
        if (readabilityScore < 30) {
            contentBreakdownIssues.push(`Very difficult to read (${readabilityScore}/100)`);
            contentBreakdownRecommendations.push('Use shorter sentences and simpler words');
        } else if (readabilityScore < 50) {
            contentBreakdownIssues.push(`Difficult to read (${readabilityScore}/100)`);
            contentBreakdownRecommendations.push('Simplify language for broader audience');
        } else if (readabilityScore < 60) {
            contentBreakdownIssues.push(`Moderately readable (${readabilityScore}/100)`);
            contentBreakdownRecommendations.push('Good readability, can be improved slightly');
        }

        const seoResponse: SEOResponse = {
            url: targetUrl,
            scannedAt: new Date().toISOString(),
            overallScore,
            scoringBreakdown: {
                seo: {
                    score: seoScore,
                    maxScore: 100,
                    percentage: `${seoScore}/100`,
                    categories: seoCategories
                },
                performance: {
                    score: performanceScore,
                    maxScore: 100,
                    percentage: `${performanceScore}/100`,
                    categories: performanceCategories
                },
                content: {
                    score: readabilityScore,
                    maxScore: 100,
                    percentage: `${readabilityScore}/100`,
                    issues: contentBreakdownIssues,
                    recommendations: contentBreakdownRecommendations
                }
            },
            performance: {
                score: performanceScore,
                fcp: loadTime < 1800 ? 'Good' : loadTime < 3000 ? 'Needs Improvement' : 'Poor',
                speedIndex: `${(loadTime / 1000).toFixed(2)}s`,
                loadTime: `${loadTime}ms`,
                pageSize,
                resourcesCount
            },
            seoScore,
            basicInformation: {
                title,
                titleLength: title.length,
                description,
                descriptionLength: description.length,
                charset,
                language,
                mobileFriendly,
                favicon,
                canonical,
                robots,
                author,
                keywords
            },
            headingStructure: {
                h1Count,
                h1Text,
                h1MatchesTitle,
                h2Count,
                h3Count,
                h4Count,
                h5Count,
                h6Count,
                properHierarchy
            },
            contentStatistics: {
                wordCount,
                paragraphs,
                readabilityScore,
                textHtmlRatio,
                avgWordsPerSentence,
                avgSyllablesPerWord: parseFloat(avgSyllablesPerWord.toFixed(2))
            },
            linksAnalysis: {
                totalLinks: allLinks.length,
                internalLinks,
                externalLinks,
                nofollowLinks,
                brokenLinks: brokenLinks.slice(0, 10),
                externalDomains: Array.from(externalDomains).slice(0, 10)
            },
            imagesAnalysis: {
                totalImages,
                withAlt,
                missingAlt,
                missingAltPercent,
                missingAltImages: missingAltImages.slice(0, 10),
                withTitle,
                lazyLoaded
            },
            topKeywords,
            openGraphTags,
            twitterCard,
            structuredData,
            securityHeaders,
            technicalSEO,
            socialMedia,
            accessibility,
            multimedia
        };

        return res.status(200).json(seoResponse);
    } catch (error: any) {
        console.error("Error analyzing SEO:", error);

        if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
            return res.status(400).json({
                error: "Could not reach the URL",
                details: "The domain does not exist or is not accessible"
            });
        }

        if (error.code === 'ETIMEDOUT') {
            return res.status(408).json({
                error: "Request timeout",
                details: "The website took too long to respond"
            });
        }

        return res.status(500).json({
            error: "Could not analyze SEO",
            details: error instanceof Error ? error.message : "Unknown error"
        });
    }
};

// Helper function to count syllables (simplified)
function countSyllables(word: string): number {
    word = word.toLowerCase();
    if (word.length <= 3) return 1;
    word = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '');
    word = word.replace(/^y/, '');
    const matches = word.match(/[aeiouy]{1,2}/g);
    return matches ? matches.length : 1;
}