package com.reclean.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Simple shared demo passcode. Does not replace real authentication or rate limiting. */
@Component
public class DemoAccessFilter extends OncePerRequestFilter {
    private final byte[] expected;

    public DemoAccessFilter(@Value("${reclean.demo-token:}") String demoToken,
                            @Value("${reclean.require-demo-token:false}") boolean required) {
        this.expected = (demoToken == null ? "" : demoToken).getBytes(StandardCharsets.UTF_8);
        if (required && this.expected.length == 0) {
            throw new IllegalStateException("RECLEAN_DEMO_TOKEN must be configured on the public server");
        }
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String uri = request.getRequestURI();
        return expected.length == 0
                || !"POST".equalsIgnoreCase(request.getMethod())
                || (!"/api/analyze".equals(uri)
                        && !"/api/analyze/like".equals(uri)
                        && !"/api/analyze/like/batch".equals(uri));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String supplied = request.getHeader("X-Demo-Token");
        byte[] actual = (supplied == null ? "" : supplied).getBytes(StandardCharsets.UTF_8);
        if (!MessageDigest.isEqual(expected, actual)) {
            response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "Demo access code required");
            return;
        }
        filterChain.doFilter(request, response);
    }
}
