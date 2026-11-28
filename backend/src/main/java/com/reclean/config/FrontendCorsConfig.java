package com.reclean.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Allow only the Vercel origin configured on the server, never a global wildcard. */
@Configuration
public class FrontendCorsConfig implements WebMvcConfigurer {
    private final String frontendOrigin;

    public FrontendCorsConfig(@Value("${app.frontend-origin:}") String frontendOrigin) {
        this.frontendOrigin = frontendOrigin == null ? "" : frontendOrigin.trim();
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        if (!frontendOrigin.isBlank()) {
            registry.addMapping("/api/analyze/like/provider")
                    .allowedOrigins(frontendOrigin).allowedMethods("GET");
            registry.addMapping("/api/instagram/posts/analyze/**")
                    .allowedOrigins(frontendOrigin)
                    .allowedMethods("GET", "POST", "OPTIONS")
                    .allowedHeaders("Content-Type")
                    .maxAge(3600);
            registry.addMapping("/api/**")
                    .allowedOrigins(frontendOrigin)
                    .allowedMethods("POST", "OPTIONS")
                    .allowedHeaders("Content-Type")
                    .maxAge(3600);
        }
    }
}
