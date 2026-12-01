package forge.web;

import forge.gamemodes.match.HostedMatch;
import forge.gui.download.GuiDownloadService;
import forge.gui.interfaces.IGuiBase;
import forge.gui.interfaces.IGuiGame;
import forge.item.PaperCard;
import forge.localinstance.skin.FSkinProp;
import forge.localinstance.skin.ISkinImage;
import forge.sound.IAudioClip;
import forge.sound.IAudioMusic;
import forge.util.FSerializableFunction;
import forge.util.ImageFetcher;
import org.jupnp.UpnpServiceConfiguration;

import java.io.File;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.function.Consumer;

/** Process-wide headless IGuiBase: no Swing, no sound, no dialogs. Per-seat interaction lives in {@link WebGuiGame}. */
final class HeadlessGuiBase implements IGuiBase {
    private final String assetsDir;

    HeadlessGuiBase(String assetsDir) { this.assetsDir = assetsDir; }

    @Override public boolean isRunningOnDesktop() { return true; }
    @Override public boolean isLibgdxPort() { return false; }
    @Override public String getCurrentVersion() { return "web"; }
    @Override public String getUserAgent() { return "Forge/" + forge.util.BuildInfo.getVersionString() + " (web)"; }
    /**
     * A real single "GUI thread", like Swing's EDT. Forge's input flow assumes click handling and
     * prompt display are serialized on one thread; running them inline races (a stale "Waiting for…"
     * can overwrite a fresh prompt). Client clicks are routed through {@link #EDT} too.
     */
    private static final Thread[] EDT_THREAD = new Thread[1];
    static final java.util.concurrent.ExecutorService EDT = java.util.concurrent.Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "web-edt"); t.setDaemon(true); EDT_THREAD[0] = t; return t; });
    static boolean onEdt() { return Thread.currentThread() == EDT_THREAD[0]; }
    private static void safe(Runnable r) { try { r.run(); } catch (Throwable t) { t.printStackTrace(); } }

    @Override public void invokeInEdtNow(Runnable r) { invokeInEdtAndWait(r); }
    @Override public void invokeInEdtLater(Runnable r) { EDT.execute(() -> safe(r)); }
    @Override public void invokeInEdtAndWait(Runnable r) {
        if (onEdt()) { r.run(); return; }
        try { EDT.submit(() -> safe(r)).get(); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        catch (java.util.concurrent.ExecutionException e) { e.printStackTrace(); }
    }
    @Override public void runBackgroundTask(String message, Runnable task) { new Thread(task, "bg").start(); }
    @Override public boolean isGuiThread() { return onEdt(); }
    @Override public String getAssetsDir() { return assetsDir; }
    @Override public ImageFetcher getImageFetcher() { return null; }
    @Override public ISkinImage getSkinIcon(FSkinProp skinProp) { return null; }
    @Override public ISkinImage getUnskinnedIcon(String path) { return null; }
    @Override public ISkinImage getCardArt(PaperCard card, boolean backFace) { return null; }
    @Override public ISkinImage createLayeredImage(PaperCard card, FSkinProp background, String overlayFilename, float opacity) { return null; }
    @Override public void clearImageCache() { }
    @Override public String encodeSymbols(String str, boolean formatReminderText) { return str; }
    @Override public int getAvatarCount() { return 0; }
    @Override public int getSleevesCount() { return 0; }
    @Override public float getScreenScale() { return 1.0f; }
    @Override public void preventSystemSleep(boolean preventSleep) { }
    @Override public void download(GuiDownloadService service, Consumer<Boolean> callback) { callback.accept(false); }
    @Override public void copyToClipboard(String text) { }
    @Override public void browseToUrl(String url) { }
    @Override public void showCardList(String title, String message, List<PaperCard> list) { }
    @Override public boolean showBoxedProduct(String title, String message, List<PaperCard> list) { return false; }
    @Override public void showBugReportDialog(String title, String text, boolean showExitAppBtn) { System.err.println("[forge-web] bug: " + title + "\n" + text); }
    @Override public void showImageDialog(ISkinImage image, String message, String title) { }
    @Override public int showOptionDialog(String message, String title, FSkinProp icon, List<String> options, int defaultOption) { return defaultOption; }
    @Override public String showInputDialog(String message, String title, FSkinProp icon, String initialInput, List<String> inputOptions, boolean isNumeric) { return initialInput; }
    @Override public String showFileDialog(String title, String defaultDir) { return null; }
    @Override public File getSaveFile(File defaultFile) { return null; }
    @Override public <T> List<T> order(String title, String top, int remainingObjectsMin, int remainingObjectsMax, List<T> sourceChoices, List<T> destChoices) { return new ArrayList<>(sourceChoices); }
    @Override public <T> List<T> getChoices(String message, int min, int max, Collection<T> choices, Collection<T> selected, FSerializableFunction<T, String> display) {
        List<T> out = new ArrayList<>(choices);
        return new ArrayList<>(out.subList(0, Math.min(Math.max(min, 0), out.size())));
    }
    @Override public PaperCard chooseCard(String title, String message, List<PaperCard> list) { return list.isEmpty() ? null : list.get(0); }
    @Override public boolean isSupportedAudioFormat(File file) { return false; }
    @Override public IAudioClip createAudioClip(String filename) { return null; }
    @Override public IAudioMusic createAudioMusic(String filename) { return null; }
    @Override public void startAltSoundSystem(String filename, boolean isSynchronized) { }
    @Override public void showSpellShop() { }
    @Override public void showBazaar() { }
    @Override public IGuiGame getNewGuiGame() { return new WebGuiGame(null); }
    @Override public HostedMatch hostMatch() { return new HostedMatch(); }
    @Override public UpnpServiceConfiguration getUpnpPlatformService() { return null; }
    @Override public boolean hasNetGame() { return false; }
}
