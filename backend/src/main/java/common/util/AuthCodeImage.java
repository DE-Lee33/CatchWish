package common.util;

import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Random;

import javax.imageio.ImageIO;

/** 인증번호 문자열을 매크로가 읽기 어려운 PNG 이미지(data URI)로 바꾼다. */
public final class AuthCodeImage {
    private static final int WIDTH = 160;
    private static final int HEIGHT = 56;

    private AuthCodeImage() {
    }

    public static String toDataUri(String code) {
        BufferedImage image = new BufferedImage(WIDTH, HEIGHT, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = image.createGraphics();
        try {
            Random random = new SecureRandom();
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setColor(new Color(245, 245, 245));
            g.fillRect(0, 0, WIDTH, HEIGHT);

            for (int i = 0; i < 6; i++) {
                g.setColor(new Color(random.nextInt(200), random.nextInt(200), random.nextInt(200)));
                g.drawLine(random.nextInt(WIDTH), random.nextInt(HEIGHT),
                        random.nextInt(WIDTH), random.nextInt(HEIGHT));
            }

            g.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 30));
            int charWidth = WIDTH / (code.length() + 1);
            for (int i = 0; i < code.length(); i++) {
                g.setColor(new Color(random.nextInt(120), random.nextInt(120), random.nextInt(120)));
                AffineTransform original = g.getTransform();
                g.rotate((random.nextDouble() - 0.5) * 0.6, charWidth * (i + 1), HEIGHT / 2.0);
                g.drawString(String.valueOf(code.charAt(i)), charWidth / 2 + charWidth * i, HEIGHT / 2 + 11);
                g.setTransform(original);
            }
        } finally {
            g.dispose();
        }

        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            ImageIO.write(image, "png", out);
            return "data:image/png;base64," + Base64.getEncoder().encodeToString(out.toByteArray());
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
