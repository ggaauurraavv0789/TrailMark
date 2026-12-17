package in.teamcyprus.trailmark;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

/** Reads signs on the phone with Google ML Kit. The model is inside the APK, so it works offline. */
@CapacitorPlugin(name = "SignReader")
public class SignReaderPlugin extends Plugin {

    private TextRecognizer reader;

    @Override
    public void load() {
        reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
    }

    @PluginMethod
    public void read(PluginCall call) {
        String image = call.getString("image");
        if (image == null) {
            call.reject("No image");
            return;
        }
        byte[] bytes = Base64.decode(image, Base64.DEFAULT);
        Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        if (bitmap == null) {
            call.reject("Image could not be opened");
            return;
        }
        reader
            .process(InputImage.fromBitmap(bitmap, 0))
            .addOnSuccessListener(result -> {
                JSObject out = new JSObject();
                out.put("text", result.getText());
                call.resolve(out);
            })
            .addOnFailureListener(error -> call.reject("Reading failed", error));
    }

    @Override
    protected void handleOnDestroy() {
        if (reader != null) reader.close();
    }
}
