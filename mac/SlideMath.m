#import <Cocoa/Cocoa.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#include <signal.h>

void showReflowBadge(BOOL active);

static NSString *label(NSString *ja, NSString *en) {
    return [[NSLocale.preferredLanguages.firstObject lowercaseString] hasPrefix:@"ja"] ? ja : en;
}

@interface PaneDelegate : NSObject <NSApplicationDelegate>
@property (strong) NSStatusItem *item;
@property (strong) NSMenuItem *status;
@property (strong) NSTask *worker;
@property (copy) NSString *home;
@property BOOL stopping;
@property (strong) NSMenuItem *gesture;
@property (strong) id mouseMonitor;
@property (strong) NSPipe *events;
@property (strong) NSPipe *requests;
@property BOOL requested;
@end

@implementation PaneDelegate
- (void)applicationDidFinishLaunching:(NSNotification *)note {
    self.home = [NSHomeDirectory() stringByAppendingPathComponent:@"Library/Application Support/SlideMath Editor"];
    self.item = [[NSStatusBar systemStatusBar] statusItemWithLength:NSSquareStatusItemLength];
    NSImage *img = [NSImage imageNamed:@"menu"];
    img.size = NSMakeSize(18, 18);
    img.template = YES;
    self.item.button.image = img;
    self.item.button.toolTip = @"SlideMath Editor";
    NSMenu *menu = [[NSMenu alloc] initWithTitle:@"SlideMath Editor"];
    self.status = [menu addItemWithTitle:label(@"SlideMath Editor を起動中…", @"Starting SlideMath Editor…") action:nil keyEquivalent:@""];
    [menu addItem:[NSMenuItem separatorItem]];
    [menu addItemWithTitle:label(@"PowerPoint を開く", @"Open PowerPoint") action:@selector(powerpoint:) keyEquivalent:@""].target = self;
    [menu addItemWithTitle:label(@"ブラウザで編集", @"Edit in Browser") action:@selector(editor:) keyEquivalent:@""].target = self;
    [menu addItemWithTitle:label(@"以前の資料で自動起動を設定…", @"Enable Startup for Older Files…") action:@selector(legacy:) keyEquivalent:@""].target = self;
    self.gesture = [menu addItemWithTitle:label(@"ダブルクリックを検出する", @"Enable Double-Click Detection") action:@selector(toggleGesture:) keyEquivalent:@""];
    self.gesture.target = self;
    self.gesture.state = [NSUserDefaults.standardUserDefaults boolForKey:@"DisableDoubleClick"] ? NSControlStateValueOff : NSControlStateValueOn;
    [menu addItem:[NSMenuItem separatorItem]];
    [menu addItemWithTitle:label(@"SlideMath Editor を終了", @"Quit SlideMath Editor") action:@selector(terminate:) keyEquivalent:@"q"].target = NSApp;
    self.item.menu = menu;
    [self start];
    [NSWorkspace.sharedWorkspace.notificationCenter addObserver:self selector:@selector(activationChanged:) name:NSWorkspaceDidActivateApplicationNotification object:nil];
    [self activationChanged:nil];
}
- (void)toggleGesture:(id)sender {
    self.gesture.state = self.gesture.state == NSControlStateValueOn ? NSControlStateValueOff : NSControlStateValueOn;
    [NSUserDefaults.standardUserDefaults setBool:self.gesture.state == NSControlStateValueOff forKey:@"DisableDoubleClick"];
    [self activationChanged:nil];
}
- (void)activationChanged:(NSNotification *)note {
    if(self.stopping || ![NSWorkspace.sharedWorkspace.frontmostApplication.bundleIdentifier.lowercaseString
            isEqualToString:@"com.microsoft.powerpoint"])showReflowBadge(NO);
    self.gesture.hidden = !self.requested;
    if (self.mouseMonitor) {
        [NSEvent removeMonitor:self.mouseMonitor];
        self.mouseMonitor = nil;
    }
    NSRunningApplication *front = NSWorkspace.sharedWorkspace.frontmostApplication;
    if (self.stopping || !self.requested || self.gesture.state != NSControlStateValueOn ||
        ![front.bundleIdentifier.lowercaseString isEqualToString:@"com.microsoft.powerpoint"]) return;
    __weak PaneDelegate *weak = self;
    // Listen only for button clicks while PowerPoint is active. Never send event
    // details, coordinates, text, or keypresses to the child process.
    self.mouseMonitor = [NSEvent addGlobalMonitorForEventsMatchingMask:NSEventMaskLeftMouseDown handler:^(NSEvent *event) {
        PaneDelegate *owner = weak;
        if (event.clickCount != 2 || !front.active || !owner.worker.running || owner.stopping) return;
        [owner.events.fileHandleForWriting writeData:[@"D" dataUsingEncoding:NSUTF8StringEncoding] error:NULL];
    }];
}
- (void)powerpoint:(id)sender {
    NSURL *app = [[NSWorkspace sharedWorkspace] URLForApplicationWithBundleIdentifier:@"com.microsoft.Powerpoint"];
    if (app) [[NSWorkspace sharedWorkspace] openApplicationAtURL:app configuration:[NSWorkspaceOpenConfiguration configuration] completionHandler:nil];
}
- (void)editor:(id)sender {
    [[NSWorkspace sharedWorkspace] openURL:[NSURL URLWithString:@"https://localhost:47831/index.html"]];
}
- (void)legacy:(id)sender {
    [[NSWorkspace sharedWorkspace] openURL:[NSURL URLWithString:@"https://localhost:47831/index.html#startup"]];
}
- (void)error:(NSString *)detail {
    if(self.stopping) return;
    self.stopping = YES;
    NSAlert *alert = [NSAlert new];
    alert.messageText = label(@"SlideMath Editor を起動できません", @"Cannot start SlideMath Editor");
    alert.informativeText = detail;
    [alert addButtonWithTitle:label(@"閉じる", @"Close")];
    [NSApp activateIgnoringOtherApps:YES];
    [alert runModal];
    [NSApp terminate:nil];
}
- (void)start {
    NSString *node = nil;
    for (NSString *p in @[@"/opt/homebrew/bin/node",@"/usr/local/bin/node",@"/opt/local/bin/node"])
        if([[NSFileManager defaultManager] isExecutableFileAtPath:p]) {node=p; break;}
    if(!node) { [self error:label(@"Node.js 20 以降をインストールしてから、もう一度開いてください。", @"Install Node.js 20 or later and try again.")]; return; }
    NSString *script=[self.home stringByAppendingPathComponent:@"server.mjs"];
    if(![[NSFileManager defaultManager] fileExistsAtPath:script]){
        [self error:label(@"まず SlideMath Installer でインストールを完了してください。", @"Run SlideMath Installer first.")]; return;
    }
    self.worker=[NSTask new];
    self.worker.executableURL=[NSURL fileURLWithPath:node];
    self.worker.arguments=@[script,@"--menu"];
    self.worker.currentDirectoryURL=[NSURL fileURLWithPath:self.home];
    self.events = [NSPipe pipe];
    self.worker.standardInput = self.events;
    NSMutableDictionary *env = [NSProcessInfo.processInfo.environment mutableCopy];
    env[@"SLIDEMATH_LAUNCHER"] = NSBundle.mainBundle.executablePath;
    self.worker.environment = env;
    self.requests=[NSPipe pipe];
    self.worker.standardOutput=self.requests;
    __weak PaneDelegate *weak = self;
    self.requests.fileHandleForReading.readabilityHandler=^(NSFileHandle *handle) {
        NSData *data = handle.availableData;
        if (!data.length) { handle.readabilityHandler=nil; return; }
        // Pipe reads can contain several gesture and reflow commands.
        dispatch_async(dispatch_get_main_queue(), ^{
            const char *bytes=data.bytes;
            for(NSUInteger i=0;i<data.length && !weak.stopping;i++){
                char c=bytes[i];
                if(c=='+' || c=='-') showReflowBadge(c=='+');
                if((c=='0'||c=='1') && weak.requested!=(c=='1')){
                    weak.requested=c=='1';
                    [weak activationChanged:nil];
                }
            }
        });
    };
    self.worker.standardError=NSFileHandle.fileHandleWithNullDevice;
    NSError *err = nil;
    if(![self.worker launchAndReturnError:&err]){ [self error:err.localizedDescription];return; }
    [self performSelector:@selector(check:) withObject:@4 afterDelay:0.6];
}
- (void)check:(NSNumber *)tries {
    if(self.stopping) return;
    NSURL *health=[NSURL URLWithString:@"https://localhost:47831/health"];
    NSURLRequest *req=[NSURLRequest requestWithURL:health cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:2.0];
    [[NSURLSession.sharedSession dataTaskWithRequest:req completionHandler:^(NSData *data, NSURLResponse *res, NSError *err) {
        NSString *text=data?[[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding]:@"";
        dispatch_async(dispatch_get_main_queue(), ^{
            if([text isEqualToString:@"SlideMath/2"]) {
                if (!self.worker.running) { [NSApp terminate:nil]; return; }
                self.status.title = label(@"SlideMath Editor　動作中", @"SlideMath Editor is running");
                [self performSelector:@selector(monitor) withObject:nil afterDelay:4];
            } else if(tries.integerValue>0 && self.worker.running) {
                [self performSelector:@selector(check:) withObject:@(tries.integerValue-1) afterDelay:0.7];
            } else {
                [self error:label(@"localhost に接続できません。ポート 47831 の使用状況を確認してください。証明書の有効期限が切れている場合は、SlideMath Installer でもう一度インストールしてください。", @"Cannot connect to localhost. Check port 47831. Run SlideMath Installer to renew an expired certificate.")];
            }
        });
    }] resume];
}
- (void)monitor {
    if(!self.stopping && !self.worker.running) [self error:label(@"ローカルサーバーが停止しました。SlideMath Editor を開き直してください。", @"The server stopped. Reopen SlideMath Editor.")];
    else if(!self.stopping) [self performSelector:@selector(monitor) withObject:nil afterDelay:4];
}
- (void)applicationWillTerminate:(NSNotification *)note {
    self.stopping=YES;
    self.requests.fileHandleForReading.readabilityHandler=nil;
    [NSWorkspace.sharedWorkspace.notificationCenter removeObserver:self];
    [self activationChanged:nil];
    if(self.worker.running) [self.worker terminate];
}
@end
// Child mode. The WebView never supplies a path. Only the Save panel determines
// where to write. Cancel produces no file and no temporary copy on disk.
static int savePDF(void) {
    NSData *data = [NSFileHandle.fileHandleWithStandardInput readDataToEndOfFile];
    if (data.length < 5 || memcmp(data.bytes, "%PDF-", 5)) return 1;
    [NSApplication sharedApplication];
    [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
    NSSavePanel *panel = NSSavePanel.savePanel;
    panel.allowedContentTypes = @[UTTypePDF];
    panel.nameFieldStringValue = @"SlideMath.pdf";
    panel.canCreateDirectories = YES;
    panel.level = NSFloatingWindowLevel;
    [NSApp activateIgnoringOtherApps:YES];
    if ([panel runModal] != NSModalResponseOK) return 2;
    if (![panel.URL.pathExtension.lowercaseString isEqualToString:@"pdf"]) return 1;
    return [data writeToURL:panel.URL options:NSDataWritingAtomic error:NULL] ? 0 : 1;
}
int listFonts(void);
int textPaths(void);
int main(int argc, const char *argv[]){
    @autoreleasepool {
        if(argc == 2 && !strcmp(argv[1], "--list-fonts")) return listFonts();
        if(argc == 2 && !strcmp(argv[1], "--text-paths")) return textPaths();
        if(argc == 2 && !strcmp(argv[1], "--save-pdf")) return savePDF();
        signal(SIGPIPE,SIG_IGN);
        NSApplication *app = NSApplication.sharedApplication;
        [app setActivationPolicy:NSApplicationActivationPolicyAccessory];
        PaneDelegate *delegate = [[PaneDelegate alloc] init];
        app.delegate=delegate;
        [app run];
    }
    return 0;
}
