package in.fonzkart.backend.catalog.rules;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

/**
 * No bundled model picture may be another model's photo (the iPhone Duo once showed the iPhone Air, the Galaxy S26 the
 * S25): every picture in catalog-2026.json, launch-prices.json and model-images.json must pass
 * CatalogModelRules.photoNamesAnotherModel for the model it is given to.
 */
class BundledPicturesTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void noBundledPictureNamesAnotherModel() throws IOException {
        List<String> wrong = new ArrayList<>();
        int checked = 0;
        for (String file : List.of("catalog-2026.json", "launch-prices.json", "model-images.json")) {
            JsonNode root = read("catalog/" + file);
            JsonNode models = root.isArray() ? root : root.path("models");
            for (JsonNode m : models) {
                String img = m.path("img").asText("");
                if (img.isEmpty()) {
                    continue;
                }
                checked++;
                String why = CatalogModelRules.photoNamesAnotherModel(img, m.path("name").asText());
                if (why != null) {
                    wrong.add(file + ": " + m.path("name").asText() + " <- " + img + " (" + why + ")");
                }
            }
        }
        assertThat(checked).isGreaterThan(100);
        assertThat(wrong).as("pictures of another model").isEmpty();
    }

    @Test
    void picturesThatNameAnotherModelAreCaught() {
        assertThat(CatalogModelRules.photoNamesAnotherModel("/models/apple/Apple_iPhone_Air.png", "iPhone Duo")).isNotNull();
        assertThat(CatalogModelRules.photoNamesAnotherModel("/models/apple/Apple_iPhone_17_Pro.png", "iPhone 18 Pro")).isNotNull();
        assertThat(CatalogModelRules.photoNamesAnotherModel("/models/samsung/Samsung_Galaxy_S25.png", "Galaxy S26 5G")).isNotNull();
        assertThat(CatalogModelRules.photoNamesAnotherModel("/models/samsung/Samsung_Galaxy_S26_Ultra_Cobalt_Violet.png",
                "Galaxy S26 5G")).isNotNull();
        assertThat(CatalogModelRules.photoNamesAnotherModel("/models/apple/Apple_iPhone_18_Pro_Burgundy.png", "iPhone 18 Pro"))
                .isNull();
        assertThat(CatalogModelRules.photoNamesAnotherModel("/models/apple/Apple_iPhone_Air_Sky_Blue.png", "iPhone 17 Air"))
                .isNull();
        assertThat(CatalogModelRules.photoNamesAnotherModel("/models/generic-device/smartphone.png", "iPhone Duo")).isNull();
    }

    private JsonNode read(String path) throws IOException {
        try (InputStream in = new ClassPathResource(path).getInputStream()) {
            return mapper.readTree(in);
        }
    }
}
