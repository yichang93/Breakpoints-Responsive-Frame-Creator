// code.ts

figma.showUI(__html__, { width: 300, height: 800 });

interface FrameData {
  intervalId: number;
  lastWidth: number;
  breakpoints: { mobile: number; tablet: number };
  components: { mobile: string; tablet: string; desktop: string };
}

let responsiveFrames: Map<string, FrameData> = new Map();

figma.on("selectionchange", () => {
  const selection = figma.currentPage.selection;
  figma.ui.postMessage({ type: 'selectionChanged', count: selection.length });
  
  const components = selection.filter(node => node.type === 'COMPONENT' || node.type === 'COMPONENT_SET');
  figma.ui.postMessage({
    type: 'updateComponents',
    components: components.map(comp => ({ id: comp.id, name: comp.name }))
  });
});

figma.ui.onmessage = async (msg) => {
  if (msg.type === 'create-responsive-frame') {
    const frame = figma.createFrame();
    frame.name = "Responsive Frame";
    frame.resize(msg.initialWidth, 800); // Default height of 800
    
    const componentInstances = await createComponentInstances(msg.components);
    
    for (const instance of componentInstances) {
      frame.appendChild(instance);
      
      // Make the instance fill the responsive frame
      instance.resize(frame.width, frame.height);
      instance.x = 0;
      instance.y = 0;
      
      // Set constraints
      if ('constraints' in instance) {
        instance.constraints = {
          horizontal: 'STRETCH',
          vertical: 'STRETCH'
        };
      }
    }
    updateContent(frame, msg.breakpoints);
    
    figma.currentPage.appendChild(frame);
    
    // Set up a timer to check for width changes
    const intervalId = setInterval(async () => {
      try {
        const node = await figma.getNodeByIdAsync(frame.id);
        if (node && node.type === "FRAME") {
          const frameData = responsiveFrames.get(frame.id);
          if (frameData && node.width !== frameData.lastWidth) {
            await updateContent(node, frameData.breakpoints);
            frameData.lastWidth = node.width;
          }
        } else {
          throw new Error("Frame not found");
        }
      } catch (error) {
        // Frame has been deleted or not found, clear the interval
        clearInterval(intervalId);
        responsiveFrames.delete(frame.id);
      }
    }, 100);
    
    // Store the frame data
    responsiveFrames.set(frame.id, {
      intervalId,
      lastWidth: frame.width,
      breakpoints: msg.breakpoints,
      components: msg.components
    });
    
    figma.viewport.scrollAndZoomIntoView([frame]);
  }
};

async function createComponentInstances(components: { [x: string]: any; }) {
  const instances = [];
  const breakpoints = ['mobile', 'tablet', 'desktop'];
  for (const breakpoint of breakpoints) {
    const componentId = components[breakpoint];
    const component = await figma.getNodeByIdAsync(componentId);
    if (component && (component.type === 'COMPONENT')) {
      const instance = component.createInstance();
      instance.name = `${breakpoint.charAt(0).toUpperCase() + breakpoint.slice(1)} Instance`;
      instances.push(instance);
    }
  }
  return instances;
}

async function updateContent(frame: FrameNode, breakpoints: { mobile: number; tablet: number; }) {
  const width = frame.width;
  
  for (const child of frame.children) {
    await updateNodeVisibility(child, width, breakpoints);
    
    // Resize child to fill the frame
    if ('resize' in child) {
      child.resize(frame.width, frame.height);
    }
  }
}

async function updateNodeVisibility(node: SceneNode, width: number, breakpoints: { mobile: number; tablet: number; }) {
  if (width < breakpoints.mobile) {
    node.visible = node.name === "Mobile Instance";
  } else if (width < breakpoints.tablet) {
    node.visible = node.name === "Tablet Instance";
  } else {
    node.visible = node.name === "Desktop Instance";
  }
}

// Check for deleted frames when the current page changes
figma.on("currentpagechange", async () => {
  for (const [frameId, frameData] of responsiveFrames.entries()) {
    try {
      await figma.getNodeByIdAsync(frameId);
    } catch (error) {
      clearInterval(frameData.intervalId);
      responsiveFrames.delete(frameId);
    }
  }
});