// Fireworks AI Service - Core API Integration

import axios, { AxiosInstance, AxiosError } from 'axios';
import {
  AIServiceConfig,
  AIChatRequest,
  MuscleAnalysisResponse,
  APIResponse,
  APIError,
  APIErrorCode,
  APIState,
} from '../../types/api.types';
import { API_CONFIG, ERROR_MESSAGES, ANALYSIS_PROMPT } from '../../config/constants';
import { ImageProcessor } from '../image/ImageProcessor';
import { CacheManager } from '../cache/CacheManager';
import { QueueManager } from '../queue/QueueManager';

export class FireworksAIService {
  private static instance: FireworksAIService;
  private axiosInstance: AxiosInstance;
  private config: AIServiceConfig;
  private cacheManager: CacheManager;
  private queueManager: QueueManager;
  private abortController: AbortController | null = null;

  private constructor() {
    this.config = this.loadConfig();
    this.axiosInstance = this.createAxiosInstance();
    this.cacheManager = CacheManager.getInstance();
    this.queueManager = QueueManager.getInstance();
  }

  public static getInstance(): FireworksAIService {
    if (!FireworksAIService.instance) {
      FireworksAIService.instance = new FireworksAIService();
    }
    return FireworksAIService.instance;
  }

  private loadConfig(): AIServiceConfig {
    return {
      apiKey: process.env.EXPO_PUBLIC_FIREWORKS_API_KEY || '',
      apiUrl: process.env.EXPO_PUBLIC_FIREWORKS_API_URL || 'https://api.fireworks.ai/inference/v1/chat/completions',
      timeout: parseInt(process.env.EXPO_PUBLIC_API_TIMEOUT || '60000'),
      maxRetries: parseInt(process.env.EXPO_PUBLIC_MAX_RETRIES || '3'),
      retryDelay: parseInt(process.env.EXPO_PUBLIC_RETRY_DELAY || '1000'),
    };
  }

  private createAxiosInstance(): AxiosInstance {
    return axios.create({
      baseURL: this.config.apiUrl,
      timeout: this.config.timeout,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }


  public async analyzeMuscleImage(
    imageUri: string,
    onProgress?: (state: APIState) => void
  ): Promise<APIResponse<MuscleAnalysisResponse>> {
    const startTime = Date.now();
    let retryCount = 0;

    console.log('🚀 === MUSCLE AI ANALYSIS (FIREWORKS) STARTED ===');
    console.log('📸 Image URI:', imageUri);
    console.log('🔑 API Key Present:', !!this.config.apiKey);
    console.log('🌐 API URL:', this.config.apiUrl);
    console.log('⏱️ Timeout:', this.config.timeout);
    console.log('🔄 Max Retries:', this.config.maxRetries);
    console.log('==============================================');

    try {
      // Validate API key first
      if (!this.config.apiKey || this.config.apiKey.trim() === '') {
        console.error('❌ API KEY ERROR: No API key provided');
        const apiError: APIError = {
          code: APIErrorCode.AUTH_ERROR,
          message: 'Missing API key',
          retryable: false,
          userMessage: 'Missing API key. Please check your environment configuration.',
        };
        return {
          success: false,
          error: apiError,
          timestamp: Date.now(),
        };
      }

      // Check cache first
      console.log('🔍 Checking cache for existing analysis...');
      const cachedResult = await this.cacheManager.getCachedAnalysis(imageUri);
      if (cachedResult) {
        console.log('✅ Found cached result, returning immediately');
        return {
          success: true,
          data: cachedResult,
          timestamp: Date.now(),
          cached: true,
        };
      }
      console.log('❌ No cached result found, proceeding with API call');

      // Update progress
      onProgress?.({
        isLoading: true,
        progress: 10,
        statusMessage: 'Preparing image for analysis...',
        error: null,
        retryCount: 0,
      });

      // Process image
      console.log('🖼️ Processing image...');
      const processedImage = await ImageProcessor.processImage(imageUri);
      console.log('✅ Image processed successfully');
      console.log('📏 Image size:', processedImage.base64.length, 'characters');

      onProgress?.({
        isLoading: true,
        progress: 30,
        statusMessage: 'Sending to AI for analysis...',
        error: null,
        retryCount: 0,
      });

      // Prepare request with primary model
      console.log('📝 Preparing API request...');
      let request = this.prepareRequest(processedImage.base64, false);
      console.log('✅ Request prepared with model:', request.model);
      console.log('📊 Request tokens limit:', request.max_tokens);

      // Execute with retry logic
      console.log('🌐 Sending request to Fireworks AI...');
      let response;
      try {
        response = await this.executeWithRetry(
          request,
          retryCount,
          onProgress
        );
        console.log('✅ Received response from API');
      } catch (primaryError) {
        console.warn('⚠️ Primary model failed, trying fallback model...');
        console.log('🔄 Preparing fallback request...');
        request = this.prepareRequest(processedImage.base64, true);
        response = await this.executeWithRetry(
          request,
          0, // Reset retry count for fallback
          onProgress
        );
        console.log('✅ Received response from fallback model');
      }

      // Parse and validate response
      console.log('🔄 Parsing API response...');
      const analysisResult = this.parseResponse(response);
      console.log('✅ Response parsed successfully');

      // Cache successful result
      console.log('💾 Caching analysis result...');
      await this.cacheManager.cacheAnalysis(imageUri, analysisResult);
      console.log('✅ Result cached successfully');

      console.log('🎉 === ANALYSIS COMPLETED SUCCESSFULLY ===');
      return {
        success: true,
        data: analysisResult,
        timestamp: Date.now(),
        cached: false,
      };
    } catch (error) {
      console.error('💥 === ANALYSIS FAILED ===');
      console.error('❌ Error details:', error);
      console.error('🔍 Error type:', typeof error);
      console.error('📝 Error message:', (error as any)?.message || 'Unknown error');
      console.error('🏗️ Error stack:', (error as any)?.stack || 'No stack trace');
      console.error('==========================');

      const apiError = this.handleError(error);
      return {
        success: false,
        error: apiError,
        timestamp: Date.now(),
      };
    } finally {
      const duration = Date.now() - startTime;
      console.log(`⏱️ Total analysis duration: ${duration}ms`);
      console.log('🏁 === ANALYSIS PROCESS ENDED ===');
    }
  }

  private prepareRequest(base64Image: string, useFallbackModel: boolean = false): AIChatRequest {
    const model = useFallbackModel ? API_CONFIG.FIREWORKS_MODEL_FALLBACK : API_CONFIG.FIREWORKS_MODEL;
    console.log(`📋 Using model: ${model}${useFallbackModel ? ' (fallback)' : ' (primary)'}`);
    
    return {
      model,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: ANALYSIS_PROMPT },
            {
              type: 'image_url',
              image_url: { url: `data:image/jpeg;base64,${base64Image}` },
            },
          ],
        },
      ],
      max_tokens: API_CONFIG.MAX_TOKENS,
      temperature: API_CONFIG.TEMPERATURE,
      top_p: API_CONFIG.TOP_P,
    };
  }

  private async executeWithRetry(
    request: AIChatRequest,
    retryCount: number,
    onProgress?: (state: APIState) => void
  ): Promise<any> {
    const maxRetries = this.config.maxRetries;

    console.log('🔄 Starting API request with retry logic...');
    console.log('🎯 Max retries allowed:', maxRetries);

    while (retryCount <= maxRetries) {
      try {
        console.log(`📡 Attempt ${retryCount + 1}/${maxRetries + 1}`);

        // Create new abort controller for this request
        this.abortController = new AbortController();
        console.log('🛡️ Abort controller created');

        // Log request details (without sensitive data)
        console.log('📤 Sending POST request to:', this.config.apiUrl);
        console.log('🔐 Authorization header present:', !!this.config.apiKey);
        console.log('⏱️ Request timeout:', this.config.timeout);
        console.log('📦 Request payload size:', JSON.stringify(request).length, 'bytes');

        const response = await this.axiosInstance.post('', request, {
          signal: this.abortController?.signal,
          timeout: this.config.timeout,
          headers: {
            Authorization: `Bearer ${this.config.apiKey}`,
            'Content-Type': 'application/json',
          },
          onUploadProgress: (progressEvent: any) => {
            const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total!);
            console.log(`📤 Upload progress: ${progress}%`);
            onProgress?.({ isLoading: true, progress, statusMessage: 'Uploading...', error: null, retryCount: 0 });
          },
        });

        console.log('✅ API request successful!');
        console.log('📊 Response status:', response.status);
        console.log('📏 Response data size:', JSON.stringify(response.data).length, 'bytes');
        console.log('🔍 Response structure:', Object.keys(response.data || {}));

        return response.data;
      } catch (error) {
        console.error(`❌ Request attempt ${retryCount + 1} failed`);

        if (axios.isCancel(error)) {
          console.error('🚫 Request was cancelled by user');
          const cancelError = new Error('REQUEST_CANCELLED');
          (cancelError as any).code = 'REQUEST_CANCELLED';
          throw cancelError;
        }

        if (axios.isAxiosError(error)) {
          console.error('🌐 Axios Error Details:');
          console.error('   Status:', error.response?.status);
          console.error('   Status Text:', error.response?.statusText);
          console.error('   Headers:', error.response?.headers);
          console.error('   Data:', error.response?.data);
          console.error('   Request URL:', error.config?.url);
          console.error('   Request Method:', error.config?.method);
        } else {
          console.error('🔥 Non-Axios Error:', error);
        }

        const isRetryable = this.isRetryableError(error as AxiosError);
        console.log('🔄 Is error retryable?', isRetryable);

        if (!isRetryable || retryCount >= maxRetries) {
          console.error('🛑 Max retries reached or error not retryable, giving up');
          throw error;
        }

        retryCount++;
        const delay = this.calculateRetryDelay(retryCount);
        console.log(`⏳ Waiting ${delay}ms before retry ${retryCount}...`);

        onProgress?.({
          isLoading: true,
          progress: 30 + retryCount * 10,
          statusMessage: `Retrying analysis (attempt ${retryCount + 1}/${maxRetries + 1})...`,
          error: null,
          retryCount,
        });

        await this.delay(delay);
      }
    }

    console.error('💥 All retry attempts exhausted');
    throw new Error('Max retries exceeded');
  }

  private isRetryableError(error: AxiosError): boolean {
    if (!error.response) {
      return true; // Network errors are retryable
    }

    const status = error.response.status;
    return status === 429 || status === 503 || status >= 500;
  }

  private calculateRetryDelay(retryCount: number): number {
    const baseDelay = this.config.retryDelay;
    const exponentialDelay = baseDelay * Math.pow(API_CONFIG.EXPONENTIAL_BACKOFF_FACTOR, retryCount - 1);
    const jitter = Math.random() * 1000; // Add random jitter
    return Math.min(exponentialDelay + jitter, 30000); // Max 30 seconds
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private parseResponse(response: any): MuscleAnalysisResponse {
    try {
      console.log('🔍 === PARSING AI RESPONSE ===');
      console.log('Full response object:', JSON.stringify(response, null, 2));
      
      const content = response.choices?.[0]?.message?.content;
      if (!content) {
        console.error('❌ No content in response');
        console.error('Response structure:', JSON.stringify(response, null, 2));
        throw { message: 'No content in response', code: 'INVALID_RESPONSE' };
      }

      // Log API response to terminal for debugging
      console.log('=== FIREWORKS API RESPONSE ===');
      console.log('Raw Response Type:', typeof content);
      console.log('Raw Response Length:', typeof content === 'string' ? content.length : JSON.stringify(content).length);
      console.log('Raw Response (first 500 chars):', typeof content === 'string' ? content.substring(0, 500) : JSON.stringify(content).substring(0, 500));
      console.log('================================');

      // Fireworks usually returns a string content for text responses
      let parsedResponse: MuscleAnalysisResponse;
      try {
        const contentStr = typeof content === 'string' ? content : JSON.stringify(content);
        console.log('📝 Content string length:', contentStr.length);
        
        // Extract JSON using multiple strategies
        let jsonString = this.extractJSON(contentStr);
        
        console.log('🔍 Extracted JSON length:', jsonString.length);
        console.log('🔍 First 200 chars:', jsonString.substring(0, 200));
        console.log('🔍 Last 200 chars:', jsonString.substring(Math.max(0, jsonString.length - 200)));
        
        // Check if JSON is valid
        if (!this.isValidJSON(jsonString)) {
          console.log('🔧 Detected invalid/truncated JSON, attempting to fix...');
          jsonString = this.fixTruncatedJSON(jsonString);
          console.log('✅ JSON fixed, new length:', jsonString.length);
        }
        
        console.log('🔄 Parsing JSON...');
        parsedResponse = JSON.parse(jsonString);
        console.log('✅ JSON parsed successfully');
        
      } catch (parseError: any) {
        console.error('❌ Failed to parse JSON from AI response');
        console.error('Parse error:', parseError.message);
        console.error('Error stack:', parseError.stack);
        console.error('Content that failed to parse (first 1000 chars):', 
          typeof content === 'string' ? content.substring(0, 1000) : JSON.stringify(content).substring(0, 1000));
        throw new Error(`AI response parsing failed: ${parseError.message}`);
      }

      // Validate the response structure
      console.log('🔍 Validating response structure...');
      this.validateAnalysisResponse(parsedResponse);
      console.log('✅ Response structure validated');

      // Log parsed muscle analysis to terminal
      console.log('=== MUSCLE ANALYSIS RESULTS ===');
      console.log('Overall Physique Score:', parsedResponse.overall_assessment.overall_physique_score);
      console.log('Body Symmetry Score:', parsedResponse.overall_assessment.body_symmetry_score);
      console.log('Muscle Analysis Count:', parsedResponse.muscle_analysis.length);
      parsedResponse.muscle_analysis.forEach((muscle) => {
        console.log(`  ${muscle.muscle_name}: ${muscle.development_score}/10 (${muscle.development_category})`);
      });
      console.log('Recommendations:', parsedResponse.recommendations.length, 'items');
      console.log('===============================');

      return parsedResponse;
    } catch (error: any) {
      console.error('💥 === PARSE RESPONSE FAILED ===');
      console.error('Error type:', typeof error);
      console.error('Error message:', error.message);
      console.error('Error details:', error);
      console.error('================================');
      throw new Error(`Invalid response format from AI: ${error.message || 'Unknown parsing error'}`);
    }
  }

  private extractJSON(contentStr: string): string {
    console.log('🔍 Attempting to extract JSON from response...');
    
    // Strategy 1: Check for markdown code blocks (```json ... ``` or ``` ... ```)
    const codeBlockPatterns = [
      /```json\s*(\{[\s\S]*?\})\s*```/,  // ```json { ... } ```
      /```\s*(\{[\s\S]*?\})\s*```/,       // ``` { ... } ```
      /`(\{[\s\S]*?\})`/,                 // `{ ... }`
    ];
    
    for (const pattern of codeBlockPatterns) {
      const match = contentStr.match(pattern);
      if (match && match[1]) {
        console.log('✅ Found JSON in markdown code block');
        return match[1].trim();
      }
    }
    
    // Strategy 2: Look for JSON object (first { to last })
    const firstBrace = contentStr.indexOf('{');
    const lastBrace = contentStr.lastIndexOf('}');
    
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const extracted = contentStr.substring(firstBrace, lastBrace + 1);
      console.log('✅ Extracted JSON from first { to last }');
      return extracted.trim();
    }
    
    // Strategy 3: Try to find complete JSON object with regex
    const jsonMatch = contentStr.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      console.log('✅ Found JSON object with regex');
      return jsonMatch[0].trim();
    }
    
    // Strategy 4: Return as-is and hope for the best
    console.log('⚠️ No JSON pattern found, returning content as-is');
    return contentStr.trim();
  }

  private isValidJSON(str: string): boolean {
    try {
      JSON.parse(str);
      return true;
    } catch {
      return false;
    }
  }

  private fixTruncatedJSON(jsonString: string): string {
    try {
      console.log('🔧 Attempting to fix truncated/invalid JSON...');
      let cleaned = jsonString.trim();

      // Remove any trailing text after the last }
      const lastBrace = cleaned.lastIndexOf('}');
      if (lastBrace !== -1 && lastBrace < cleaned.length - 1) {
        console.log('🔧 Removing trailing text after last }');
        cleaned = cleaned.substring(0, lastBrace + 1);
      }

      // Remove any leading text before the first {
      const firstBrace = cleaned.indexOf('{');
      if (firstBrace > 0) {
        console.log('🔧 Removing leading text before first {');
        cleaned = cleaned.substring(firstBrace);
      }

      // Count open and close braces
      let openBraces = (cleaned.match(/\{/g) || []).length;
      let closeBraces = (cleaned.match(/\}/g) || []).length;
      console.log(`🔧 Braces: ${openBraces} open, ${closeBraces} close`);
      
      while (closeBraces < openBraces) {
        console.log('🔧 Adding missing }');
        cleaned += '}';
        closeBraces++;
      }

      // Count open and close brackets
      let openBrackets = (cleaned.match(/\[/g) || []).length;
      let closeBrackets = (cleaned.match(/\]/g) || []).length;
      console.log(`🔧 Brackets: ${openBrackets} open, ${closeBrackets} close`);
      
      while (closeBrackets < openBrackets) {
        console.log('🔧 Adding missing ]');
        cleaned += ']';
        closeBrackets++;
      }

      // Remove trailing commas before closing braces/brackets
      cleaned = cleaned.replace(/,(\s*[}\]])/g, '$1');
      console.log('🔧 Removed trailing commas');

      // Remove incomplete string values (strings that don't close)
      // This handles cases where the response was cut off mid-string
      cleaned = cleaned.replace(/"[^"]*$/g, '""');
      console.log('🔧 Fixed incomplete strings');

      // Try to parse - if still invalid, try more aggressive fixes
      if (!this.isValidJSON(cleaned)) {
        console.log('🔧 Still invalid, trying aggressive fixes...');
        
        // Find the last complete object/array
        const lastCompleteMatch = cleaned.match(/^.*\}(?=\s*$)/s);
        if (lastCompleteMatch) {
          cleaned = lastCompleteMatch[0];
          console.log('🔧 Extracted last complete object');
        }
      }

      console.log('✅ Fixed JSON length:', cleaned.length);
      
      // Final validation
      if (this.isValidJSON(cleaned)) {
        console.log('✅ Fixed JSON is now valid');
        return cleaned;
      } else {
        console.error('❌ Unable to fix JSON, still invalid');
        throw new Error('Unable to fix truncated JSON response');
      }
    } catch (error) {
      console.error('❌ Failed to fix truncated JSON:', error);
      throw new Error('Unable to fix truncated JSON response');
    }
  }

  private validateAnalysisResponse(data: any): void {
    console.log('🔍 Validating analysis response structure...');
    
    const requiredFields = ['analysis_metadata', 'muscle_analysis', 'overall_assessment', 'recommendations'];
    for (const field of requiredFields) {
      if (!data[field]) {
        console.error(`❌ Missing required field: ${field}`);
        console.error('Available fields:', Object.keys(data));
        throw new Error(`Missing required field: ${field}`);
      }
      console.log(`✅ Field '${field}' present`);
    }

    if (!data.analysis_metadata.image_quality) {
      console.error('❌ Missing image_quality in analysis_metadata');
      throw new Error('Invalid analysis metadata: missing image_quality');
    }
    
    if (typeof data.analysis_metadata.analysis_confidence !== 'number') {
      console.error('❌ Invalid analysis_confidence type:', typeof data.analysis_metadata.analysis_confidence);
      throw new Error('Invalid analysis metadata: analysis_confidence must be a number');
    }
    console.log('✅ Analysis metadata valid');

    if (!Array.isArray(data.muscle_analysis)) {
      console.error('❌ muscle_analysis is not an array:', typeof data.muscle_analysis);
      throw new Error('Invalid muscle analysis data: must be an array');
    }
    
    // Allow empty array if image quality is poor or no muscles visible
    if (data.muscle_analysis.length === 0) {
      console.warn('⚠️ muscle_analysis array is empty - no muscles detected in photo');
      console.log('Image quality:', data.analysis_metadata.image_quality);
      console.log('Analysis confidence:', data.analysis_metadata.analysis_confidence);
      
      // This is acceptable - AI couldn't detect muscles (poor photo, clothing, etc.)
      // We'll return this result and let the user know
      console.log('✅ Accepting empty muscle analysis (no muscles visible)');
    } else {
      console.log(`✅ Muscle analysis array has ${data.muscle_analysis.length} entries`);
    }

    for (let i = 0; i < data.muscle_analysis.length; i++) {
      const muscle = data.muscle_analysis[i];
      if (!muscle.muscle_name) {
        console.error(`❌ Muscle entry ${i} missing muscle_name`);
        throw new Error(`Invalid muscle analysis entry ${i}: missing muscle_name`);
      }
      if (typeof muscle.development_score !== 'number') {
        console.error(`❌ Muscle entry ${i} has invalid development_score type:`, typeof muscle.development_score);
        throw new Error(`Invalid muscle analysis entry ${i}: development_score must be a number`);
      }
      if (muscle.development_score < 1 || muscle.development_score > 10) {
        console.error(`❌ Muscle entry ${i} has out-of-range development_score:`, muscle.development_score);
        throw new Error(`Invalid muscle analysis entry ${i}: development_score must be between 1-10`);
      }
    }
    console.log('✅ All muscle analysis entries valid');
    
    console.log('✅ Response validation complete');
  }

  private handleError(error: any): APIError {
    console.error('🚨 === ERROR HANDLER ACTIVATED (FIREWORKS) ===');
    console.error('🔍 Error type:', typeof error);
    console.error('📝 Error message:', error?.message);
    console.error('🏗️ Error constructor:', error?.constructor?.name);

    if (error?.message === 'REQUEST_CANCELLED' || (error as any)?.code === 'REQUEST_CANCELLED') {
      return {
        code: 'CANCELLED',
        message: 'Request cancelled by user',
        retryable: false,
        userMessage: 'Analysis cancelled',
      };
    }

    if (axios.isAxiosError(error)) {
      console.error('🌐 This is an Axios error');

      if (!error.response) {
        console.error('❌ Network error - no response received');
        console.error('🔗 Possible causes: No internet, DNS issues, server down');
        return {
          code: APIErrorCode.NETWORK_ERROR,
          message: error.message,
          retryable: true,
          userMessage: ERROR_MESSAGES.NETWORK_ERROR,
        };
      }

      const status = error.response.status;
      const data = error.response.data;
      console.error('📊 HTTP Status:', status);
      console.error('📄 Response data:', data);
      console.error('🔗 Request URL:', error.config?.url);
      console.error('🔑 Auth header present:', !!error.config?.headers?.Authorization);

      switch (status) {
        case 401:
          console.error('🔐 Authentication failed - check API key');
          return {
            code: APIErrorCode.AUTH_ERROR,
            message: 'Authentication failed - Invalid API key',
            details: data,
            retryable: false,
            userMessage: 'Authentication Error: Invalid or missing API key. Set EXPO_PUBLIC_FIREWORKS_API_KEY in your .env and restart the app.',
          };
        case 404:
          console.error('🔎 Model not found or inaccessible');
          return {
            code: APIErrorCode.UNKNOWN_ERROR,
            message: 'Model not found or inaccessible',
            details: data,
            retryable: false,
            userMessage: 'Model Error: The requested model was not found or is inaccessible. Verify model ID (accounts/fireworks/models/llama-v3p2-11b-vision-instruct), serverless availability, and API key permissions.',
          };
        case 429:
          console.error('🚦 Rate limit exceeded');
          return {
            code: APIErrorCode.RATE_LIMIT,
            message: 'Rate limit exceeded',
            details: data,
            retryable: true,
            userMessage: ERROR_MESSAGES.RATE_LIMIT,
          };
        case 408:
        case 504:
          console.error('⏰ Request timeout');
          return {
            code: APIErrorCode.API_TIMEOUT,
            message: 'Request timeout',
            details: data,
            retryable: true,
            userMessage: ERROR_MESSAGES.API_TIMEOUT,
          };
        case 400:
          console.error('📝 Bad request - check request format');
          return {
            code: APIErrorCode.UNKNOWN_ERROR,
            message: `Bad request: ${JSON.stringify(data)}`,
            details: data,
            retryable: false,
            userMessage: 'Request Error: Invalid request format. Please try with a different image.',
          };
        case 403:
          console.error('🚫 Forbidden - insufficient permissions');
          return {
            code: APIErrorCode.AUTH_ERROR,
            message: 'Forbidden - insufficient permissions',
            details: data,
            retryable: false,
            userMessage: 'Permission Error: Your API key does not have sufficient permissions.',
          };
        default:
          if (status >= 500) {
            console.error('🔥 Server error');
            return {
              code: APIErrorCode.SERVER_ERROR,
              message: `Server error: ${status}`,
              details: data,
              retryable: true,
              userMessage: `Server Error (${status}): The AI service is temporarily unavailable. Please try again later.`,
            };
          } else {
            console.error('❓ Unexpected HTTP status');
            return {
              code: APIErrorCode.UNKNOWN_ERROR,
              message: `HTTP ${status}: ${JSON.stringify(data)}`,
              details: data,
              retryable: false,
              userMessage: `Unexpected Error (${status}): Please try again or contact support.`,
            };
          }
      }
    }

    console.error('🔥 Non-Axios error occurred');
    console.error('📋 Full error object:', error);

    return {
      code: APIErrorCode.UNKNOWN_ERROR,
      message: error.message || 'Unknown error occurred',
      retryable: false,
      userMessage: `Unexpected Error: ${error.message || 'Something went wrong'}. Please try again.`,
    };
  }

  public cancelCurrentRequest(): void {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }

  public async testConnection(): Promise<boolean> {
    try {
      const testRequest = {
        model: API_CONFIG.FIREWORKS_MODEL,
        messages: [
          {
            role: 'user',
            content: [{ type: 'text', text: 'Test connection' }],
          },
        ],
        max_tokens: 10,
      };


      await this.axiosInstance.post('', testRequest, {
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 5000,
      });

      return true;
    } catch (error) {
      console.error('Connection test failed:', error);
      return false;
    }
  }
}
