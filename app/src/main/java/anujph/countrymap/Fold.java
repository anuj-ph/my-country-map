package anujph.countrymap;

import android.app.Activity;
import android.content.Context;
import android.graphics.Rect;

import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.List;

// Where a folding phone folds. Its maker puts this in the phone itself, as androidx.window.extensions, so the app needs no library for it.
// On a phone that does not fold, or that tells it in another way, nothing happens and the app only goes by the size of its window
final class Fold {
    Rect at; // null when the window is not across a fold
    boolean half;
    private final Runnable changed;
    private Object part, listener;
    private Method remove;

    private Fold(Runnable changed) { this.changed = changed; }

    static Fold watch(Activity a, Runnable changed) {
        try {
            Object ext = Class.forName("androidx.window.extensions.WindowExtensionsProvider").getMethod("getWindowExtensions").invoke(null);
            Class<?> all = Class.forName("androidx.window.extensions.WindowExtensions"), layout = Class.forName("androidx.window.extensions.layout.WindowLayoutComponent");
            Fold f = new Fold(changed);
            f.part = all.getMethod("getWindowLayoutComponent").invoke(ext);
            if (f.part == null) return null;
            Class<?> takes;
            Method add;
            try { // newer phones
                takes = Class.forName("androidx.window.extensions.core.util.function.Consumer");
                add = layout.getMethod("addWindowLayoutInfoListener", Context.class, takes);
            } catch (ReflectiveOperationException e) {
                takes = java.util.function.Consumer.class;
                add = layout.getMethod("addWindowLayoutInfoListener", Activity.class, takes);
            }
            f.remove = layout.getMethod("removeWindowLayoutInfoListener", takes);
            f.listener = Proxy.newProxyInstance(takes.getClassLoader() == null ? Fold.class.getClassLoader() : takes.getClassLoader(), new Class<?>[]{takes}, (self, m, x) -> {
                switch (m.getName()) {
                    case "accept": a.runOnUiThread(() -> f.read(x[0])); return null;
                    case "equals": return self == x[0];
                    case "hashCode": return System.identityHashCode(self);
                    case "toString": return "Fold";
                    default: return null;
                }
            });
            add.invoke(f.part, a, f.listener);
            return f;
        } catch (Throwable e) { return null; }
    }

    private void read(Object info) {
        Rect to = null;
        boolean open = false;
        try {
            for (Object o : (List<?>) info.getClass().getMethod("getDisplayFeatures").invoke(info)) {
                Class<?> k = o.getClass();
                if (!k.getName().endsWith("FoldingFeature")) continue;
                to = (Rect) k.getMethod("getBounds").invoke(o);
                open = Integer.valueOf(2).equals(k.getMethod("getState").invoke(o)); // 1 flat, 2 half open
            }
        } catch (ReflectiveOperationException | RuntimeException e) { to = null; }
        at = to;
        half = open;
        changed.run();
    }

    void stop() {
        try { if (part != null) remove.invoke(part, listener); } catch (ReflectiveOperationException | RuntimeException e) { /* already gone */ }
    }
}
