#import <Cocoa/Cocoa.h>
#import <os/log.h>

// The document never contains the spinner. Position a noninteractive overlay
// by the pointer when a width change is detected. No event tap, screen capture,
// or communication of pointer coordinates to the task pane is needed.
static const CGFloat badgeSize = 30;
// Debug diagnostics contain only lifecycle events, never content or positions.
static os_log_t badgeLog;


@interface ReflowRing : NSView
@property unsigned frames;
@end
@implementation ReflowRing
- (void)drawRect:(NSRect)dirty {
    BOOL dark = [[self.effectiveAppearance bestMatchFromAppearancesWithNames:
        @[NSAppearanceNameAqua,NSAppearanceNameDarkAqua]] isEqual:NSAppearanceNameDarkAqua];
    [(dark ? [NSColor colorWithWhite:0.15 alpha:0.97] : NSColor.whiteColor) setFill];
    [[NSBezierPath bezierPathWithOvalInRect:self.bounds] fill];
    NSColor *ink = dark ? [NSColor colorWithSRGBRed:0.79 green:0.76 blue:1 alpha:1]
                        : [NSColor colorWithSRGBRed:0.34 green:0.29 blue:0.83 alpha:1];
    NSPoint center = NSMakePoint(NSMidX(self.bounds),NSMidY(self.bounds));
    NSBezierPath *track = [NSBezierPath bezierPathWithOvalInRect:NSInsetRect(self.bounds,7.5,7.5)];
    track.lineWidth=2.25;
    [[ink colorWithAlphaComponent:0.19] setStroke];
    [track stroke];
    CGFloat angle = NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion ? 0 :
        -360 * fmod(NSProcessInfo.processInfo.systemUptime,0.78) / 0.78;
    NSBezierPath *arc = [NSBezierPath bezierPath];
    [arc appendBezierPathWithArcWithCenter:center radius:7.5 startAngle:angle endAngle:angle+165];
    arc.lineWidth=track.lineWidth;
    arc.lineCapStyle=NSLineCapStyleRound;
    [ink setStroke];
    [arc stroke];
    if(self.window.isVisible){
        self.frames++;
        if(self.frames==1)os_log_debug(badgeLog,"Reflow ring drawn");
        if(self.frames==4)os_log_debug(badgeLog,"Reflow ring animating");
    }
}
@end

static NSPoint badgeOrigin(NSPoint pointer) {
    NSPoint point = NSMakePoint(pointer.x+11,pointer.y+11);
    for(NSScreen *screen in NSScreen.screens) {
        if(!NSPointInRect(pointer,screen.frame))continue;
        NSRect bounds=NSInsetRect(screen.visibleFrame,4,4);
        if(point.x+badgeSize>NSMaxX(bounds))point.x=pointer.x-11-badgeSize;
        if(point.y+badgeSize>NSMaxY(bounds))point.y=pointer.y-11-badgeSize;
        point.x=MAX(NSMinX(bounds),MIN(point.x,NSMaxX(bounds)-badgeSize));
        point.y=MAX(NSMinY(bounds),MIN(point.y,NSMaxY(bounds)-badgeSize));
        break;
    }
    return point;
}

void showReflowBadge(BOOL active) {
    static NSPanel *panel;
    static NSTimer *timer;
    if(!badgeLog)badgeLog=os_log_create("local.slidemath.launcher","reflow");
    [timer invalidate];
    timer=nil;
    if(!active || ![NSWorkspace.sharedWorkspace.frontmostApplication.bundleIdentifier.lowercaseString
                     isEqualToString:@"com.microsoft.powerpoint"]) {
        if(active)os_log_debug(badgeLog,"Reflow ring skipped outside PowerPoint");
        if(panel.isVisible)os_log_debug(badgeLog,"Reflow ring dismissed");
        [panel orderOut:nil];
        return;
    }
    if(!panel) {
        NSRect frame=NSMakeRect(0,0,badgeSize,badgeSize);
        panel=[[NSPanel alloc] initWithContentRect:frame
            styleMask:NSWindowStyleMaskBorderless|NSWindowStyleMaskNonactivatingPanel
            backing:NSBackingStoreBuffered defer:NO];
        panel.title=@"SlideMath";
        panel.backgroundColor=NSColor.clearColor;
        panel.opaque=NO;
        panel.hasShadow=YES;
        panel.ignoresMouseEvents=YES;
        panel.hidesOnDeactivate=NO;
        panel.level=NSFloatingWindowLevel;
        panel.animationBehavior=NSWindowAnimationBehaviorNone;
        panel.collectionBehavior=NSWindowCollectionBehaviorTransient|NSWindowCollectionBehaviorIgnoresCycle|
            NSWindowCollectionBehaviorCanJoinAllSpaces|NSWindowCollectionBehaviorFullScreenAuxiliary;
        panel.contentView=[[ReflowRing alloc] initWithFrame:frame];
    }
    [panel setFrameOrigin:badgeOrigin(NSEvent.mouseLocation)];
    ((ReflowRing *)panel.contentView).frames=0;
    panel.contentView.needsDisplay=YES;
    [panel orderFrontRegardless];
    // Follow a drag only until release. Freeze the badge beside the handle.
    __block BOOL dragging=(NSEvent.pressedMouseButtons & 1)!=0;
    NSTimeInterval deadline=NSProcessInfo.processInfo.systemUptime+10;
    timer=[NSTimer scheduledTimerWithTimeInterval:1.0/30 repeats:YES block:^(NSTimer *tick) {
        if(NSProcessInfo.processInfo.systemUptime>=deadline) {showReflowBadge(NO);return;}
        if(dragging){
            [panel setFrameOrigin:badgeOrigin(NSEvent.mouseLocation)];
            dragging=(NSEvent.pressedMouseButtons & 1)!=0;
        }
        if(!NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion)
            panel.contentView.needsDisplay=YES;
    }];
}
