"""
Translation service module for web content translation.

This module provides high-level translation services built on top of the LLMOrchestrator,
specifically designed for web content translation with features like:
- Context-aware translation
- Format preservation
- Batch processing
- Quality validation
- Caching for performance
"""

import json
import hashlib
from typing import Dict, List, Optional, Any, Tuple
from enum import Enum
from dataclasses import dataclass
import asyncio
from datetime import datetime, timedelta

from app.services.llm_service import LLMOrchestrator, LLMProvider
from app.core.cache import cache_manager
from app.utils.logger import get_logger

logger = get_logger(__name__)


class ContentType(str, Enum):
    """Supported content types for translation"""
    PLAIN_TEXT = "plain_text"
    HTML = "html"
    MARKDOWN = "markdown"
    JSON = "json"
    XML = "xml"


class TranslationQuality(str, Enum):
    """Translation quality levels"""
    DRAFT = "draft"        # Fast, may have minor errors
    STANDARD = "standard"  # Balanced speed and quality
    PREMIUM = "premium"    # Highest quality, slower


@dataclass
class TranslationRequest:
    """Translation request structure"""
    text: str
    source_language: str = "auto"
    target_language: str = "zh"
    content_type: ContentType = ContentType.PLAIN_TEXT
    quality: TranslationQuality = TranslationQuality.STANDARD
    context: Optional[str] = None
    preserve_formatting: bool = True
    use_cache: bool = True


@dataclass
class TranslationResult:
    """Translation result structure"""
    translated_text: str
    source_language: str
    target_language: str
    confidence_score: float
    provider: str
    content_type: ContentType
    quality: TranslationQuality
    cached: bool = False
    processing_time_ms: int = 0
    cost_estimate_usd: float = 0.0
    notes: Optional[str] = None


class TranslationService:
    """
    High-level translation service with caching, validation, and optimization.
    """
    
    def __init__(self):
        self.llm_orchestrator = LLMOrchestrator()
        self.cache_ttl = 3600  # 1 hour cache
        
        # Quality settings mapping
        self.quality_settings = {
            TranslationQuality.DRAFT: {
                "temperature": 0.3,
                "max_retries": 1,
                "use_context": False
            },
            TranslationQuality.STANDARD: {
                "temperature": 0.2,
                "max_retries": 2,
                "use_context": True
            },
            TranslationQuality.PREMIUM: {
                "temperature": 0.1,
                "max_retries": 3,
                "use_context": True
            }
        }
    
    def _generate_cache_key(self, request: TranslationRequest) -> str:
        """Generate cache key for translation request"""
        cache_data = {
            "text": request.text,
            "source": request.source_language,
            "target": request.target_language,
            "type": request.content_type.value,
            "quality": request.quality.value,
            "context": request.context,
            "formatting": request.preserve_formatting
        }
        cache_string = json.dumps(cache_data, sort_keys=True)
        return f"translation:{hashlib.md5(cache_string.encode()).hexdigest()}"
    
    async def translate(self, request: TranslationRequest) -> TranslationResult:
        """
        Translate content with caching and optimization
        
        Args:
            request: Translation request parameters
            
        Returns:
            Translation result with metadata
        """
        start_time = datetime.now()
        
        # Check cache first
        if request.use_cache:
            cache_key = self._generate_cache_key(request)
            cached_result = await cache_manager.get(cache_key)
            
            if cached_result:
                logger.info(f"Translation cache hit for key: {cache_key}")
                result = TranslationResult(**cached_result)
                result.cached = True
                return result
        
        try:
            # Get quality settings
            settings = self.quality_settings[request.quality]
            
            # Prepare context for content type
            context = self._prepare_context(request, settings)
            
            # Perform translation
            translation_data = await self.llm_orchestrator.translate(
                text=request.text,
                source_language=request.source_language,
                target_language=request.target_language,
                context=context,
                preserve_formatting=request.preserve_formatting
            )
            
            # Calculate processing time
            processing_time = (datetime.now() - start_time).total_seconds() * 1000
            
            # Estimate cost
            cost_estimate = self.llm_orchestrator.estimate_translation_cost(
                text=request.text
            )
            
            # Create result
            result = TranslationResult(
                translated_text=translation_data["translated_text"],
                source_language=translation_data.get("detected_source_language", request.source_language),
                target_language=request.target_language,
                confidence_score=translation_data.get("confidence_score", 0.8),
                provider=translation_data["provider"],
                content_type=request.content_type,
                quality=request.quality,
                processing_time_ms=int(processing_time),
                cost_estimate_usd=cost_estimate["total_cost_usd"],
                notes=translation_data.get("notes")
            )
            
            # Cache the result
            if request.use_cache:
                cache_data = {
                    "translated_text": result.translated_text,
                    "source_language": result.source_language,
                    "target_language": result.target_language,
                    "confidence_score": result.confidence_score,
                    "provider": result.provider,
                    "content_type": result.content_type.value,
                    "quality": result.quality.value,
                    "processing_time_ms": result.processing_time_ms,
                    "cost_estimate_usd": result.cost_estimate_usd,
                    "notes": result.notes
                }
                await cache_manager.set(cache_key, cache_data, ttl=self.cache_ttl)
            
            logger.info(f"Translation completed in {processing_time:.2f}ms")
            return result
            
        except Exception as e:
            logger.error(f"Translation failed: {e}")
            # Return error result
            processing_time = (datetime.now() - start_time).total_seconds() * 1000
            return TranslationResult(
                translated_text=f"Translation failed: {str(e)}",
                source_language=request.source_language,
                target_language=request.target_language,
                confidence_score=0.0,
                provider="error",
                content_type=request.content_type,
                quality=request.quality,
                processing_time_ms=int(processing_time),
                notes=f"Error: {str(e)}"
            )
    
    def _prepare_context(self, request: TranslationRequest, settings: Dict[str, Any]) -> Optional[str]:
        """Prepare context based on content type and quality settings"""
        if not settings["use_context"] and not request.context:
            return None
        
        context_parts = []
        
        # Add user-provided context
        if request.context:
            context_parts.append(f"Domain context: {request.context}")
        
        # Add content type specific context
        if request.content_type == ContentType.HTML:
            context_parts.append("This is HTML content. Preserve all HTML tags, attributes, and structure.")
        elif request.content_type == ContentType.MARKDOWN:
            context_parts.append("This is Markdown content. Preserve all formatting syntax including links, headers, and code blocks.")
        elif request.content_type == ContentType.JSON:
            context_parts.append("This is JSON content. Preserve the JSON structure and only translate string values.")
        elif request.content_type == ContentType.XML:
            context_parts.append("This is XML content. Preserve all XML tags and structure, translate only text content.")
        
        # Add quality-specific instructions
        if request.quality == TranslationQuality.PREMIUM:
            context_parts.append("Provide the highest quality translation with perfect accuracy and natural flow.")
        elif request.quality == TranslationQuality.DRAFT:
            context_parts.append("Provide a quick, functional translation focusing on conveying the main message.")
        
        return " ".join(context_parts) if context_parts else None
    
    async def batch_translate(
        self,
        requests: List[TranslationRequest]
    ) -> List[TranslationResult]:
        """
        Translate multiple content items efficiently
        
        Args:
            requests: List of translation requests
            
        Returns:
            List of translation results
        """
        if not requests:
            return []
        
        # Group requests by similar parameters for batch processing
        grouped_requests = self._group_requests(requests)
        results = []
        
        for group in grouped_requests:
            if len(group) == 1:
                # Single request
                result = await self.translate(group[0])
                results.append(result)
            else:
                # Batch process similar requests
                try:
                    batch_results = await self._batch_translate_similar(group)
                    results.extend(batch_results)
                except Exception as e:
                    logger.error(f"Batch translation failed, falling back to individual: {e}")
                    # Fallback to individual translation
                    for req in group:
                        result = await self.translate(req)
                        results.append(result)
        
        return results
    
    def _group_requests(self, requests: List[TranslationRequest]) -> List[List[TranslationRequest]]:
        """Group similar requests for batch processing"""
        groups = {}
        
        for request in requests:
            # Create grouping key based on translation parameters
            group_key = (
                request.source_language,
                request.target_language,
                request.content_type,
                request.quality,
                request.preserve_formatting
            )
            
            if group_key not in groups:
                groups[group_key] = []
            groups[group_key].append(request)
        
        return list(groups.values())
    
    async def _batch_translate_similar(self, requests: List[TranslationRequest]) -> List[TranslationResult]:
        """Translate a group of similar requests in batch"""
        if not requests:
            return []
        
        # Use the first request as template for batch parameters
        template = requests[0]
        texts = [req.text for req in requests]
        
        start_time = datetime.now()
        
        # Perform batch translation
        batch_results = await self.llm_orchestrator.batch_translate(
            texts=texts,
            source_language=template.source_language,
            target_language=template.target_language,
            context=self._prepare_context(template, self.quality_settings[template.quality]),
            preserve_formatting=template.preserve_formatting
        )
        
        processing_time = (datetime.now() - start_time).total_seconds() * 1000
        
        # Convert to TranslationResult objects
        results = []
        for i, (request, batch_result) in enumerate(zip(requests, batch_results)):
            if "error" in batch_result:
                # Handle error case
                result = TranslationResult(
                    translated_text=f"Translation failed: {batch_result['error']}",
                    source_language=request.source_language,
                    target_language=request.target_language,
                    confidence_score=0.0,
                    provider="error",
                    content_type=request.content_type,
                    quality=request.quality,
                    processing_time_ms=int(processing_time / len(requests)),
                    notes=f"Batch error: {batch_result['error']}"
                )
            else:
                # Successful translation
                result = TranslationResult(
                    translated_text=batch_result["translated_text"],
                    source_language=batch_result.get("source_language", request.source_language),
                    target_language=batch_result["target_language"],
                    confidence_score=batch_result.get("confidence_score", 0.8),
                    provider=batch_result["provider"],
                    content_type=request.content_type,
                    quality=request.quality,
                    processing_time_ms=int(processing_time / len(requests)),
                    cost_estimate_usd=batch_result.get("cost_estimate_usd", 0.0),
                    notes=f"Batch translation #{batch_result.get('batch_index', i)}"
                )
            
            results.append(result)
        
        return results
    
    async def validate_translation(
        self,
        original_text: str,
        translated_text: str,
        source_language: str,
        target_language: str
    ) -> Dict[str, Any]:
        """
        Validate translation quality using reverse translation
        
        Args:
            original_text: Original text
            translated_text: Translated text
            source_language: Source language code
            target_language: Target language code
            
        Returns:
            Validation results with quality metrics
        """
        try:
            # Perform reverse translation
            reverse_request = TranslationRequest(
                text=translated_text,
                source_language=target_language,
                target_language=source_language,
                quality=TranslationQuality.STANDARD,
                use_cache=False  # Don't cache validation translations
            )
            
            reverse_result = await self.translate(reverse_request)
            
            # Calculate similarity score (simple character-based)
            similarity_score = self._calculate_similarity(original_text, reverse_result.translated_text)
            
            return {
                "validation_successful": True,
                "similarity_score": similarity_score,
                "reverse_translation": reverse_result.translated_text,
                "quality_assessment": "high" if similarity_score > 0.8 else "medium" if similarity_score > 0.6 else "low",
                "notes": f"Reverse translation similarity: {similarity_score:.2f}"
            }
            
        except Exception as e:
            logger.error(f"Translation validation failed: {e}")
            return {
                "validation_successful": False,
                "error": str(e),
                "quality_assessment": "unknown"
            }
    
    def _calculate_similarity(self, text1: str, text2: str) -> float:
        """Calculate simple similarity score between two texts"""
        if not text1 or not text2:
            return 0.0
        
        # Simple character-based similarity
        text1_clean = text1.lower().replace(" ", "")
        text2_clean = text2.lower().replace(" ", "")
        
        # Calculate longest common subsequence ratio
        longer = text1_clean if len(text1_clean) > len(text2_clean) else text2_clean
        shorter = text2_clean if longer == text1_clean else text1_clean
        
        if not longer:
            return 1.0
        
        matches = sum(1 for a, b in zip(longer, shorter) if a == b)
        return matches / len(longer)
    
    async def get_supported_languages(self) -> Dict[str, List[str]]:
        """
        Get list of supported languages for translation
        
        Returns:
            Dictionary with source and target language lists
        """
        # Common language codes supported
        supported_languages = {
            "en": "English",
            "zh": "Chinese (Simplified)",
            "zh-TW": "Chinese (Traditional)",
            "ja": "Japanese",
            "ko": "Korean",
            "es": "Spanish",
            "fr": "French",
            "de": "German",
            "it": "Italian",
            "pt": "Portuguese",
            "ru": "Russian",
            "ar": "Arabic",
            "hi": "Hindi",
            "th": "Thai",
            "vi": "Vietnamese"
        }
        
        return {
            "source_languages": {**supported_languages, "auto": "Auto-detect"},
            "target_languages": supported_languages
        }
    
    async def get_translation_stats(self) -> Dict[str, Any]:
        """
        Get translation service statistics
        
        Returns:
            Service statistics and health metrics
        """
        providers = self.llm_orchestrator.get_available_providers()
        
        return {
            "available_providers": providers,
            "supported_content_types": [ct.value for ct in ContentType],
            "quality_levels": [ql.value for ql in TranslationQuality],
            "cache_enabled": True,
            "cache_ttl_seconds": self.cache_ttl,
            "service_status": "healthy" if providers else "degraded"
        }


# Global translation service instance
translation_service = TranslationService()