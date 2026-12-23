import "../../App.css";
import Box from "@mui/material/Box";
import Tabs from "@mui/material/Tabs";
import { Menu as MenuIcon } from "@mui/icons-material";
import {
  Slider,
  MenuItem,
  Drawer,
  IconButton,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from "@mui/material";
import Tab from "@mui/material/Tab";
import Button from "../styledbutton";
import Select from "../styledselect";
import { useState, useRef, useEffect, useContext, useCallback } from "react";

import voice from "../../assets/images/voice-play.png";
import voice_pause from "../../assets/images/voice-pause.png";
import sample1 from "../../assets/images/sample1.jpg";
import sample2 from "../../assets/images/sample2.jpg";
import sample3 from "../../assets/images/sample3.jpg";
import sample4 from "../../assets/images/sample4.jpg";

import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import SplitAndMerge from "../SplitAndMerge";
import Tutor from "../features/tutor/Tutor";
import { HomeContext } from "../context/HomeContext";

//returns a tab panel
function TabPanel(props) {
  const { children, tabValue, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={tabValue !== index}
      id={`simple-tabpanel-${index}`}
      aria-labelledby={`simple-tab-${index}`}
      {...other}
    >
      {tabValue === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

const REGION_PALETTE = [
  [230, 25, 75],
  [60, 180, 75],
  [255, 200, 30],
  [0, 130, 200],
  [245, 130, 48],
  [145, 30, 180],
  [70, 240, 240],
  [240, 50, 230],
  [170, 215, 40],
  [250, 190, 212],
  [0, 128, 128],
  [170, 110, 40],
  [128, 0, 0],
  [100, 100, 220],
];

function getRectangleStats(integrals, x, y, width, height) {
  const { stride, sums, squaredSums } = integrals;
  const topLeft = y * stride + x;
  const topRight = topLeft + width;
  const bottomLeft = (y + height) * stride + x;
  const bottomRight = bottomLeft + width;

  return {
    count: width * height,
    sum: sums[bottomRight] - sums[topRight] - sums[bottomLeft] + sums[topLeft],
    squaredSum:
      squaredSums[bottomRight] -
      squaredSums[topRight] -
      squaredSums[bottomLeft] +
      squaredSums[topLeft],
  };
}

function getVariance(count, sum, squaredSum) {
  return Math.max(0, squaredSum / count - (sum / count) ** 2);
}

function getMaximumDeviation(gray, width, region, mean) {
  let maximumDeviation = 0;
  for (let y = region.y; y < region.y + region.height; y++) {
    for (let x = region.x; x < region.x + region.width; x++) {
      maximumDeviation = Math.max(
        maximumDeviation,
        Math.abs(gray[y * width + x] - mean),
      );
    }
  }
  return maximumDeviation;
}

function buildRegionIntegrals(gray, width, height) {
  const stride = width + 1;
  const sums = new Float64Array(stride * (height + 1));
  const squaredSums = new Float64Array(stride * (height + 1));

  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    let rowSquaredSum = 0;
    for (let x = 0; x < width; x++) {
      const value = gray[y * width + x];
      rowSum += value;
      rowSquaredSum += value * value;
      const index = (y + 1) * stride + x + 1;
      sums[index] = sums[index - stride] + rowSum;
      squaredSums[index] = squaredSums[index - stride] + rowSquaredSum;
    }
  }

  return { stride, sums, squaredSums };
}

function splitRegions(
  integrals,
  gray,
  width,
  height,
  threshold,
  minimumSize,
  criterion,
) {
  const leaves = [];
  const stack = [{ x: 0, y: 0, width, height }];

  while (stack.length) {
    const region = stack.pop();
    const stats = getRectangleStats(
      integrals,
      region.x,
      region.y,
      region.width,
      region.height,
    );
    const halfWidth = region.width >> 1;
    const halfHeight = region.height >> 1;
    const canSplit = halfWidth >= minimumSize && halfHeight >= minimumSize;
    const shouldSplit =
      criterion === "stdDev"
        ? getVariance(stats.count, stats.sum, stats.squaredSum) >
          threshold * threshold
        : getMaximumDeviation(
            gray,
            width,
            region,
            stats.sum / stats.count,
          ) > threshold;

    if (canSplit && shouldSplit) {
      const rightWidth = region.width - halfWidth;
      const bottomHeight = region.height - halfHeight;
      stack.push(
        { x: region.x, y: region.y, width: halfWidth, height: halfHeight },
        {
          x: region.x + halfWidth,
          y: region.y,
          width: rightWidth,
          height: halfHeight,
        },
        {
          x: region.x,
          y: region.y + halfHeight,
          width: halfWidth,
          height: bottomHeight,
        },
        {
          x: region.x + halfWidth,
          y: region.y + halfHeight,
          width: rightWidth,
          height: bottomHeight,
        },
      );
    } else {
      leaves.push({ ...region, ...stats });
    }
  }

  return leaves;
}

function getAdjacentRegionPairs(labels, width, height, regionCount) {
  const pairs = new Set();
  const addPair = (first, second) => {
    if (first === second) return;
    const low = Math.min(first, second);
    const high = Math.max(first, second);
    pairs.add(low * regionCount + high);
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const label = labels[y * width + x];
      if (x + 1 < width) addPair(label, labels[y * width + x + 1]);
      if (y + 1 < height) addPair(label, labels[(y + 1) * width + x]);
    }
  }

  return Array.from(pairs, (pair) => [
    Math.floor(pair / regionCount),
    pair % regionCount,
  ]);
}

function splitAndMergeRegions(
  gray,
  width,
  height,
  threshold,
  minimumSize,
  criterion,
) {
  const integrals = buildRegionIntegrals(gray, width, height);
  const leaves = splitRegions(
    integrals,
    gray,
    width,
    height,
    threshold,
    minimumSize,
    criterion,
  );
  const initialRegions = leaves.length;
  const labels = new Int32Array(width * height);

  leaves.forEach((region, id) => {
    for (let y = region.y; y < region.y + region.height; y++) {
      labels.fill(
        id,
        y * width + region.x,
        y * width + region.x + region.width,
      );
    }
  });

  const parents = Int32Array.from({ length: initialRegions }, (_, id) => id);
  const counts = Float64Array.from(leaves, (region) => region.count);
  const sums = Float64Array.from(leaves, (region) => region.sum);
  const squaredSums = Float64Array.from(leaves, (region) => region.squaredSum);
  const findRoot = (region) => {
    while (parents[region] !== region) {
      parents[region] = parents[parents[region]];
      region = parents[region];
    }
    return region;
  };

  let adjacentPairs = getAdjacentRegionPairs(
    labels,
    width,
    height,
    initialRegions,
  );
  let merges = 0;

  while (true) {
    const seen = new Set();
    const candidates = [];
    for (const [first, second] of adjacentPairs) {
      const a = findRoot(first);
      const b = findRoot(second);
      if (a === b) continue;

      const low = Math.min(a, b);
      const high = Math.max(a, b);
      const key = low * initialRegions + high;
      if (seen.has(key)) continue;
      seen.add(key);
      const mergeDifference =
        criterion === "stdDev"
          ? getVariance(
              counts[a] + counts[b],
              sums[a] + sums[b],
              squaredSums[a] + squaredSums[b],
            )
          : Math.abs(sums[a] / counts[a] - sums[b] / counts[b]);
      candidates.push([
        a,
        b,
        mergeDifference,
      ]);
    }

    candidates.sort((a, b) => a[2] - b[2]);
    adjacentPairs = candidates.map(([a, b]) => [a, b]);
    let passMerges = 0;

    for (const [first, second] of adjacentPairs) {
      const a = findRoot(first);
      const b = findRoot(second);
      if (a === b) continue;

      const count = counts[a] + counts[b];
      const sum = sums[a] + sums[b];
      const squaredSum = squaredSums[a] + squaredSums[b];
      const shouldMerge =
        criterion === "stdDev"
          ? getVariance(count, sum, squaredSum) <= threshold * threshold
          : Math.abs(sums[a] / counts[a] - sums[b] / counts[b]) <= threshold;
      if (shouldMerge) {
        parents[b] = a;
        counts[a] = count;
        sums[a] = sum;
        squaredSums[a] = squaredSum;
        passMerges++;
      }
    }

    merges += passMerges;
    if (!passMerges) break;
  }

  const remap = new Int32Array(initialRegions).fill(-1);
  let finalRegions = 0;
  for (let id = 0; id < initialRegions; id++) {
    const root = findRoot(id);
    if (remap[root] < 0) remap[root] = finalRegions++;
  }

  const finalLabels = new Int32Array(width * height);
  for (let index = 0; index < finalLabels.length; index++) {
    finalLabels[index] = remap[findRoot(labels[index])];
  }

  return {
    labels: finalLabels,
    leaves: leaves.map(({ x, y, width: leafWidth, height: leafHeight, count, sum }) => ({
      x,
      y,
      width: leafWidth,
      height: leafHeight,
      count,
      sum,
    })),
    initialRegions,
    merges,
    finalRegions,
  };
}

function getRegionColors(labels, width, height, regionCount) {
  const neighbours = Array.from({ length: regionCount }, () => new Set());
  for (const [a, b] of getAdjacentRegionPairs(
    labels,
    width,
    height,
    regionCount,
  )) {
    neighbours[a].add(b);
    neighbours[b].add(a);
  }

  const colors = new Int32Array(regionCount).fill(-1);
  for (let region = 0; region < regionCount; region++) {
    const used = new Set();
    neighbours[region].forEach((neighbour) => {
      if (colors[neighbour] >= 0) used.add(colors[neighbour]);
    });
    let colorIndex = 0;
    while (colorIndex < REGION_PALETTE.length && used.has(colorIndex)) {
      colorIndex++;
    }
    colors[region] =
      colorIndex < REGION_PALETTE.length
        ? colorIndex
        : region % REGION_PALETTE.length;
  }
  return colors;
}

export default function SplittingAndMergingPage() {
  const {
    isMobile,
    setIsImageProcessed: setTutorImageProcessed,
    isInstructionOpen,
    setIsInstructionOpen,
    setInstructionsList,
    setTutorSteps,
    startTutor,
    handleSpeechToggle,
    tutorBtnRef,
    isSpeaking,
    isPausedSpeaking,
    sentences,
    currentSentenceIndex,
    instructionsList,
    closeInstructions,
    setIsTutorOpen,
    setTutorStep,
    setShowWelcome,
    stop,
    isTutorOpen,
    tutorStep,
  } = useContext(HomeContext);

  const inputImageRef = useRef(null);
  const [uploadedImageName, setUploadedImageName] = useState(null);
  const [isInputImageAnimationPlaying, setIsInputImageAnimationPlaying] =
    useState(false);
  const [isImageProcessed, setIsImageProcessed] = useState(false);
  const [isAnimationPlaying, setIsAnimationPlaying] = useState(false);
  const [criterion, setCriterion] = useState("stdDev");
  const [threshold, setThreshold] = useState(15);
  const [statistics, setStatistics] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [minimumRegionSize, setMinimumRegionSize] = useState(1);
  const workingResolution = 512;
  const [zoomLevel, setZoomLevel] = useState(100);
  const automaticProcessTimer = useRef(null);
  const imageSelectionVersion = useRef(0);

  useEffect(
    () => () => {
      if (automaticProcessTimer.current !== null) {
        window.clearTimeout(automaticProcessTimer.current);
      }
    },
    [],
  );

  const notifyE = useCallback((msg) => {
    toast.error(msg, {
      theme: "dark",
      position: "bottom-left", // Set toast position
      autoClose: 5000, // Toast auto-closes after 5 seconds
      hideProgressBar: false, // Show progress bar
      closeOnClick: true, // Close toast when clicked
      pauseOnHover: true, // Pause when hovered
      draggable: true, // Enable dragging
    });
  }, []);

  const notifyS = useCallback((msg) => {
    toast.success(msg, {
      theme: "dark",
      position: "bottom-left",
      autoClose: 3500,
      hideProgressBar: false,
      closeOnClick: true,
      pauseOnHover: true,
      draggable: true,
    });
  }, []);

  const handlePrint = () => {
    window.print(); // Triggers the print dialog
  };

  const [openSplitModal, setOpenSplitModal] = useState(false);

  const exp2 = () => {
    setOpenSplitModal(true);
    setIsTutorOpen(false);
    setTutorStep(0);
    setShowWelcome(false);
    stop();
  };

  const clearAutomaticProcessTimer = () => {
    if (automaticProcessTimer.current !== null) {
      window.clearTimeout(automaticProcessTimer.current);
      automaticProcessTimer.current = null;
    }
  };

  const splitAndMerge = useCallback(({ notifyOnSuccess = true } = {}) => {
    const imageElement = inputImageRef.current;
    if (!imageElement?.naturalWidth || !imageElement?.naturalHeight) {
      notifyE("Please select an image and wait for it to finish loading.");
      return;
    }

    const processingVersion = imageSelectionVersion.current;
    setIsProcessing(true);
    window.setTimeout(() => {
      if (processingVersion !== imageSelectionVersion.current) {
        setIsProcessing(false);
        return;
      }

      try {
        const scale = Math.min(
          1,
          workingResolution /
            Math.max(imageElement.naturalWidth, imageElement.naturalHeight),
        );
        const width = Math.max(
          1,
          Math.round(imageElement.naturalWidth * scale),
        );
        const height = Math.max(
          1,
          Math.round(imageElement.naturalHeight * scale),
        );
        const sourceCanvas = document.createElement("canvas");
        sourceCanvas.width = width;
        sourceCanvas.height = height;
        const sourceContext = sourceCanvas.getContext("2d", {
          willReadFrequently: true,
        });
        if (!sourceContext)
          throw new Error("Could not read the selected image.");
        sourceContext.fillStyle = "#fff";
        sourceContext.fillRect(0, 0, width, height);
        sourceContext.imageSmoothingQuality = "high";
        sourceContext.drawImage(imageElement, 0, 0, width, height);

        const rgba = sourceContext.getImageData(0, 0, width, height).data;
        const gray = new Uint8ClampedArray(width * height);
        for (let index = 0; index < gray.length; index++) {
          gray[index] = Math.round(
            0.299 * rgba[index * 4] +
              0.587 * rgba[index * 4 + 1] +
              0.114 * rgba[index * 4 + 2],
          );
        }

        const startedAt = performance.now();
        const result = splitAndMergeRegions(
          gray,
          width,
          height,
          threshold,
          minimumRegionSize,
          criterion,
        );
        const elapsed = Math.round(performance.now() - startedAt);
        const colorIndices = getRegionColors(
          result.labels,
          width,
          height,
          result.finalRegions,
        );
        const segmentedCanvas = document.getElementById("finalImage");
        const overlayCanvas = document.getElementById("overlayImage");

        [segmentedCanvas, overlayCanvas].forEach((canvas) => {
          canvas.width = width;
          canvas.height = height;
        });

        const segmentedContext = segmentedCanvas.getContext("2d");
        const overlayContext = overlayCanvas.getContext("2d");
        if (!segmentedContext || !overlayContext) {
          throw new Error("Could not render the segmentation result.");
        }
        const segmentedPixels = segmentedContext.createImageData(width, height);
        const overlayPixels = overlayContext.createImageData(width, height);
        for (let index = 0; index < gray.length; index++) {
          const color = REGION_PALETTE[colorIndices[result.labels[index]]];
          const offset = index * 4;
          segmentedPixels.data[offset] = color[0];
          segmentedPixels.data[offset + 1] = color[1];
          segmentedPixels.data[offset + 2] = color[2];
          segmentedPixels.data[offset + 3] = 255;
          overlayPixels.data[offset] = gray[index];
          overlayPixels.data[offset + 1] = gray[index];
          overlayPixels.data[offset + 2] = gray[index];
          overlayPixels.data[offset + 3] = 255;
        }
        result.leaves.forEach((leaf) => {
          const right = leaf.x + leaf.width - 1;
          const bottom = leaf.y + leaf.height - 1;

          for (let y = leaf.y; y <= bottom; y++) {
            const offset = (y * width + right) * 4;
            overlayPixels.data[offset] = 0;
            overlayPixels.data[offset + 1] = 255;
            overlayPixels.data[offset + 2] = 255;
          }
          for (let x = leaf.x; x <= right; x++) {
            const offset = (bottom * width + x) * 4;
            overlayPixels.data[offset] = 0;
            overlayPixels.data[offset + 1] = 255;
            overlayPixels.data[offset + 2] = 255;
          }
        });
        segmentedContext.putImageData(segmentedPixels, 0, 0);
        overlayContext.putImageData(overlayPixels, 0, 0);

        setStatistics({
          ...result,
          criterion,
          threshold,
          minimumSize: minimumRegionSize,
          width,
          height,
          elapsed,
        });
        setIsImageProcessed(true);
        setIsAnimationPlaying(true);
        window.setTimeout(() => setIsAnimationPlaying(false), 1000);
        if (notifyOnSuccess) {
          notifyS("Process completed.");
        }
      } catch (error) {
        notifyE(`Simulation failed: ${error.message}`);
      } finally {
        setIsProcessing(false);
      }
    }, 30);
  }, [criterion, minimumRegionSize, notifyE, notifyS, threshold]);

  useEffect(() => {
    if (
      !isImageProcessed ||
      !statistics ||
      (statistics.criterion === criterion &&
        statistics.threshold === threshold &&
        statistics.minimumSize === minimumRegionSize)
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      automaticProcessTimer.current = null;
      splitAndMerge({ notifyOnSuccess: false });
    }, 250);
    automaticProcessTimer.current = timer;

    return () => {
      window.clearTimeout(timer);
      if (automaticProcessTimer.current === timer) {
        automaticProcessTimer.current = null;
      }
    };
  }, [
    criterion,
    isImageProcessed,
    minimumRegionSize,
    splitAndMerge,
    statistics,
    threshold,
  ]);

  //sets variable which defines which tab is active
  const tabValue = 1;

  const initialImages = [sample1, sample2, sample3, sample4];

  // State to hold the images
  const [images, setImages] = useState(initialImages);

  const [selectedImage, setSelectedImage] = useState(0);
  const handleImageChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notifyE("Please choose a valid image file.");
      event.target.value = "";
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      notifyE("Image files must be 15 MB or smaller.");
      event.target.value = "";
      return;
    }

    imageSelectionVersion.current++;
    clearAutomaticProcessTimer();
    setIsImageProcessed(false);
    setStatistics(null);
    if (isTutorOpen && tutorStep >= 9) {
      setTutorStep(8);
    }
    setUploadedImageName(file.name);
    setIsInputImageAnimationPlaying(true);
    setTimeout(() => setIsInputImageAnimationPlaying(false), 1200);
    const imageUrl = URL.createObjectURL(file);
    const foundIndex = images.length;
    setImages((previousImages) => [...previousImages, imageUrl]);
    setSelectedImage(foundIndex);
  };

  const handleImageClick = (index) => {
    imageSelectionVersion.current++;
    clearAutomaticProcessTimer();
    setSelectedImage(index);
    setUploadedImageName("");
    setIsImageProcessed(false);
    setStatistics(null);
    if (isTutorOpen && tutorStep >= 9) {
      setTutorStep(8);
    }
    setIsInputImageAnimationPlaying(true);
    setTimeout(() => {
      setIsInputImageAnimationPlaying(false);
    }, 500);
  };
  const instr = () => {
    setIsInstructionOpen(true);
  };

  const handleClose3Modal = () => {
    setOpenSplitModal(false); // Close the modal
    setIsTutorOpen(false);
    setTutorStep(0);
    setShowWelcome(false);
    // Stop speech completely
    stop();
  };

  // Tutor related state updates when image is processed
  useEffect(() => {
    setTutorImageProcessed(isImageProcessed);
  }, [isImageProcessed, setTutorImageProcessed]);

  // Tutor steps
  useEffect(() => {
    const steps = [
      {
        title: "Welcome",
        content:
          "Welcome to the Region Splitting and Merging experiment. This experiment demonstrates how an image is recursively divided into smaller homogeneous regions and how similar regions are combined to obtain the final segmentation.",
        targetId: "guided-tutor-btn",
        placement: "bottom",
      },

      {
        title: "Read Instructions",
        content:
          "Click here to view detailed instructions about performing the region splitting and merging process experiment and understanding the generated results.",
        targetId: "instruction-btn",
        placement: "bottom",
        offset: [-60, 12],
      },
      {
        title: "Sound Control",
        content:
          "Use this button to mute or unmute the guided audio explanation at any time during the experiment.",
        targetId: "sound-btn",
        placement: "bottom",
        offset: [-60, 12],
      },
      {
        title: "Select Image",
        content:
          "Select one of the sample images. The selected image will serve as the input for region splitting and merging segmentation. By default the first image is selected.",
        targetId: "image-selection-zone",
        placement: "right-start",
        offset: [-70, 12],
      },
      {
        title: "Upload Image",
        content:
          "Alternatively, you may upload your own image to observe how the region splitting and merging process works on different patterns.",
        targetId: "upload-btn-zone",
        placement: "right-start",
        offset: [-35, 22],
      },
    ];

    steps.push(
      {
        title: "Homogeneity Criterion",
        content:
          "Choose the Homogeneity Criterion. Standard Deviation splits regions whose standard deviation exceeds the Threshold and merges adjacent regions whose combined standard deviation is at or below it. Region Mean splits regions whose maximum deviation from the region mean exceeds the Threshold and merges adjacent regions whose means differ by no more than the Threshold.",
        targetId: "std-deviation-zone",
        placement: "right",
        offset: [0, 10],
      },
      {
        title: "Minimum Region Size",
        content:
          "Adjust the minimum region size from 1 to 64 pixels. Splitting stops when either child region would be smaller than this value.",
        targetId: "minimum-region-size-zone",
        placement: "right",
        offset: [0, 10],
      },

      {
        title: "Process Image",
        content:
          "Click Process to recursively split non-uniform regions, merge adjacent regions with similar combined variance, and render the results and statistics.",
        targetId: "process-button-zone",
        placement: "bottom",
        offset: [-60, 12],
      },
    );

    if (!isImageProcessed) {
      steps.push({
        title: "Action Required",
        content: "Click the 'Process' button to continue to the next step.",
        targetId: "process-button-zone",
        placement: "top",
        offset: [0, 10],
      });
    }
    steps.push(
      {
        title: "After Merging (Final Output)",
        content:
          "This output shows the final regions after adjacent regions have been merged, with a distinct colour for each region.",
        targetId: "output-image-zone",
        placement: "top",
        offset: [0, 12],
      },
      {
        title: "After Splitting (Quadtree)",
        content:
          "This output shows the grayscale image with quadtree partition lines for each leaf region after splitting, before merging.",
        targetId: "segmentation-overlay-zone",
        placement: "top",
        offset: [0, 12],
      },
      {
        title: "Statistics",
        content:
          "After processing, this panel reports the split region count, successful merges, final region count, settings, processed image size, and elapsed time.",
        targetId: "statistics-zone",
        placement: "top",
        offset: [0, 12],
      },
      {
        title: "Print Results",
        content:
          "Click Print to save or document the experimental results and observations.",
        targetId: "print-button-zone",
        placement: "bottom",
        offset: [-60, 12],
      },

      {
        title: "Explore Concept",
        content:
          "Click the Concept button to understand the theory of quadtree decomposition, homogeneity criteria, recursive splitting, and region merging used in this segmentation technique.",
        targetId: "concept-button-zone",
        placement: "top",
        offset: [-60, 12],
      },
    );
    setTutorSteps(steps);
  }, [setTutorSteps, isImageProcessed]);
  // Instructions list
  useEffect(() => {
    setInstructionsList({
  0: [
    "Step:1 Select one of the sample images or upload your own image using the Upload File button.",
    "Step:2 Choose a Homogeneity Criterion (Standard Deviation or Region Mean).",
    "Step:3 Adjust the Threshold slider to control when regions split and merge.",
    "Step:4 Set the Minimum Region Size slider (1–64 px) to limit how small regions can split. Working Resolution is fixed at 512 pixels.",
    "Step:5 Click the Process button to run splitting and merging.",
    "Step:6 Compare Output image After Splitting with Final Segmented Output image and review the Statistics displayed.",
    "Step:7 Click the Print button to print the result.",
    "Note: Click the Concept button to get a detailed explanation.",
  ],
    });
  }, [setInstructionsList]);
const boldKeywords = [
  "Upload File",
  "Process",
  "Print",
  "Concept",
  "Homogeneity Criterion",
  "Standard Deviation",
  "Region Mean",
  "Threshold",
  "Minimum Region Size",
  "Working Resolution",
  "Output After Splitting image",
  "Final Segmented Output image",
  "Statistics",
  "Step",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "Note",
];


  return (
    <>
      <div id="main-box" className="region-splitting-page">
        <div id="bottom-footer"> &copy; 2026 Virtual Labs, IIT Roorkee</div>

        <div id="top-header">
          {/* Hamburger Icon for Mobile */}

          {/* Drawer for Mobile View */}

          {/* Tabs for Desktop */}
          <h2 className="header-heading">
            Region Splitting and Merging Segmentation
          </h2>
          <div id="header_button">
            <Button
              id="sound-btn"
              title={isSpeaking && !isPausedSpeaking ? "Pause" : "Play"}
              onClick={handleSpeechToggle}
            >
              <img
                src={isSpeaking && !isPausedSpeaking ? voice_pause : voice}
                alt="voice"
                style={{ width: "40px", height: "auto" }}
              />
            </Button>

            <Button
              id="instruction-btn"
              style={{
                color: "#1D2A6D",
                backgroundColor: "#ffffffff",
                fontWeight: "bold",
                marginLeft: "10px",
                borderRadius: "20px",
                padding: "5px 15px",
              }}
              onClick={instr}
            >
              Instructions
            </Button>
            <Button
              id="guided-tutor-btn"
              ref={tutorBtnRef}
              style={{
                color: "#1D2A6D",
                backgroundColor: "#FFD700",
                fontWeight: "bold",

                margin: "auto auto",
                marginLeft: "10px",
                borderRadius: "20px",
                padding: "5px 15px",
                height: "40px",
              }}
              onClick={startTutor}
            >
              {isMobile ? "Tutor" : "Guided Tutor"}
            </Button>
          </div>

          {/* Instructions Modal */}
          <Dialog
            open={isInstructionOpen}
            onClose={closeInstructions}
            aria-labelledby="instructions-dialog-title"
            aria-describedby="instructions-dialog-description"
            style={{ height: "80%" }}
          >
            <DialogTitle id="instructions-dialog-title">
              Instructions – Region Splitting and Merging
            </DialogTitle>

            <DialogContent style={{ paddingTop: "10px" }}>
              <ul style={{ lineHeight: "1.8", listStyleType: "none" }}>
                {instructionsList[0]?.map((step, index) => {
                  // Find if this step contains the currently spoken sentence
                  // This is a bit tricky because useSpeechController splits by sentences
                  // but each step in instructionsList might be one or more sentences.
                  // For simplicity, we'll check if the current sentence is part of this step.
                  const isCurrentStepSpeaking =
                    isSpeaking &&
                    !isPausedSpeaking &&
                    isInstructionOpen &&
                    sentences[currentSentenceIndex] &&
                    step.includes(sentences[currentSentenceIndex]);

                  return (
                    <li
                      key={index}
                      className={
                        isCurrentStepSpeaking ? "highlight-sentence" : ""
                      }
                      style={{
                        transition: "background-color 0.3s ease",
                        borderRadius: "4px",
                        padding: "2px 4px",
                      }}
                    >
                      {step
                        .split(new RegExp(`(${boldKeywords.join("|")})`, "g"))
                        .map((part, i) =>
                          boldKeywords.includes(part) ? (
                            <strong key={i}>{part}</strong>
                          ) : (
                            part
                          ),
                        )}
                    </li>
                  );
                })}
              </ul>
            </DialogContent>

            <DialogActions>
              <Button
                onClick={closeInstructions}
                color="primary"
                style={{
                  borderRadius: "20px",
                  backgroundColor: "#162882ff",
                  color: "#ffffffff",
                  width: "100px",
                  height: "40px",
                }}
              >
                Close
              </Button>
            </DialogActions>
          </Dialog>
        </div>

        <div id="mainbox" style={{ top: "50px" }}>
          <TabPanel tabValue={tabValue} index={1}>
            <div class="flex-container">
              <div class="flex-item-left">
                <div id="left_bar">
                  <Box
                    sx={{
                      width: "100%",
                      height: "85%",
                      display: "flex",
                      flexDirection: "column",
                      border: 1,
                      borderColor: "divider",
                      borderRadius: 2,
                      backgroundColor: "#ffffffff",
                      boxShadow: `
    0 4px 8px rgba(0,0,0,0.15),
    0 8px 16px rgba(0,0,0,0.10),
    0 16px 24px rgba(0,0,0,0.05)
  `,
                      transition: "all 0.3s ease-in-out",
                      "&:hover": {
                        transform: "translateY(-4px)",
                        boxShadow: `
      0 6px 12px rgba(0,0,0,0.2),
      0 12px 24px rgba(0,0,0,0.15),
      0 20px 40px rgba(0,0,0,0.1)
    `,
                      },
                    }}
                  >
                    <Box
                      sx={{
                        p: 0,
                        position: "sticky",
                        alignItems: "center",
                        borderBottom: 1,
                        borderTopRightRadius: 8,
                        borderTopLeftRadius: 8,
                        borderColor: "divider",
                        backgroundColor: "#CDD5E7",
                        color: "#1D2A6D",
                        height: "50px",
                        display: "flex",
                        alignContent: "center",
                        justifyContent: "center",
                      }}
                    >
                      <h3>Region Splitting Tools</h3>
                    </Box>
                    <Box
                      sx={{
                        p: 2,
                        display: "flex",
                        flexDirection: "column",
                        gap: 2,
                        alignContent: "center",
                        justifyContent: "center",
                        textAlign: "center",
                        overflowY: "scroll",
                        "&::-webkit-scrollbar": { width: "5px" },
                        "&::-webkit-scrollbar-thumb": {
                          backgroundColor: "#555",
                          borderRadius: 2,
                        },
                      }}
                    >
                      <div class="contentog">
                        <h4
                          style={{
                            margin: "5px 0px",
                            textAlign: "left",
                            color: "#444444",
                          }}
                        >
                          Choose an Image:
                        </h4>
                        <div
                          id="image-selection-zone"
                          className="image-grid"
                          sx={{
                            width: "100%",
                            position: "relative",
                            alignContent: "center",
                            justifyContent: "center",
                            textAlign: "center",
                          }}
                        >
                          <div
                            id="row"
                            className="image-grid"
                            style={{
                              display: "flex",
                              justifyContent: "center",
                              alignItems: "center",
                              gap: "5px",
                              marginBottom: "5px",
                            }}
                          >
                            <div
                              className="gridImage gridImageOne"
                              onClick={() => handleImageClick(0)}
                            >
                              <img
                                src={sample1}
                                alt="Sample 3"
                                style={{ width: "100%", height: "auto" }}
                              />
                            </div>
                            <div
                              className="gridImage gridImageTwo"
                              onClick={() => handleImageClick(1)}
                            >
                              <img
                                src={sample2}
                                alt="Sample 4"
                                style={{ width: "100%", height: "auto" }}
                              />
                            </div>
                          </div>
                          <div
                            id="row"
                            style={{
                              display: "flex",
                              justifyContent: "center",
                              alignItems: "center",
                              gap: "5px",
                            }}
                          >
                            <div
                              className="gridImage gridImageThree"
                              onClick={() => handleImageClick(2)}
                            >
                              <img
                                src={sample3}
                                alt="Sample 3"
                                style={{ width: "100%", height: "auto" }}
                              />
                            </div>
                            <div
                              className="gridImage gridImageFour"
                              onClick={() => handleImageClick(3)}
                            >
                              <img
                                src={sample4}
                                alt="Sample 4"
                                style={{ width: "100%", height: "auto" }}
                              />
                            </div>
                          </div>
                        </div>

                        <div style={{ marginTop: "15px", textAlign: "center" }}>
                          <label
                            id="upload-btn-zone"
                            htmlFor="file-upload"
                            className="upload-btn"
                          >
                            <svg
                              className="upload-icon"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                            >
                              <path d="M12 16V4" />
                              <path d="M8 8l4-4 4 4" />
                              <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                            </svg>
                            Upload file
                          </label>

                          <input
                            id="file-upload"
                            type="file"
                            accept="image/*"
                            onChange={handleImageChange}
                            hidden
                          />
                        </div>
                        {uploadedImageName && (
                          <p className="upload-success">
                            {uploadedImageName} image uploaded
                          </p>
                        )}
                      </div>
                      <div
                        id="std-deviation-zone"
                        style={{ textAlign: "left" }}
                      >
                        <h4
                          style={{
                            margin: "5px 0px",
                            color: "#444444",
                          }}
                        >
                          Homogeneity Criterion:
                        </h4>
                        <Select
                          aria-label="Homogeneity Criterion"
                          value={criterion}
                          disabled={isProcessing}
                          onChange={(event) => {
                            const nextCriterion = event.target.value;
                            setCriterion(nextCriterion);
                            setThreshold(nextCriterion === "stdDev" ? 15 : 20);
                          }}
                          sx={{
                            marginBottom: "8px",
                            border: "1px solid #1D2A6D",
                            borderRadius: "4px",
                            "& .MuiSelect-select": {
                              padding: "8px 12px",
                              color: "#1D2A6D",
                            },
                            "& .MuiSvgIcon-root": { color: "#1D2A6D" },
                          }}
                        >
                          <MenuItem value="stdDev">
                            Standard Deviation (σ)
                          </MenuItem>
                          <MenuItem value="mean">Region Mean (μ)</MenuItem>
                        </Select>
                                                <p style={{ margin: "0 0 8px", color: "#555" }}>
                          {criterion === "stdDev"
                            ? "Split if σ(R) > T · Merge if σ(R₁ ∪ R₂) ≤ T"
                            : "Split if max|I(p) − μ(R)| > T · Merge if |μ₁ − μ₂| ≤ T"}
                        </p>
                        <h4
                          style={{
                            margin: "5px 0px",
                            color: "#444444",
                          }}
                        >
                          {criterion === "stdDev"
                            ? "Std Deviation Threshold"
                            : "Mean Difference Threshold"}
                          : {threshold}
                        </h4>
                        <Slider
                          aria-label={
                            criterion === "stdDev"
                              ? "Std Deviation Threshold"
                              : "Mean Difference Threshold"
                          }
                          min={1}
                          max={criterion === "stdDev" ? 80 : 100}
                          step={1}
                          value={threshold}
                          valueLabelDisplay="auto"
                          disabled={isProcessing}
                          onChange={(_, value) => setThreshold(Number(value))}
                        />

                      </div>
                      <div id="minimum-region-size-zone">
                        <h4
                          style={{
                            margin: "5px 0px",
                            textAlign: "left",
                            color: "#444444",
                          }}
                        >
                          Minimum Region Size: {minimumRegionSize} px
                        </h4>
                        <Slider
                          aria-label="Minimum region size"
                          min={1}
                          max={64}
                          step={1}
                          value={minimumRegionSize}
                          valueLabelDisplay="auto"
                          disabled={isProcessing}
                          onChange={(_, value) => {
                            setMinimumRegionSize(Number(value));
                          }}
                        />
                      </div>
                    </Box>
                  </Box>
                </div>
              </div>

              <div class="flex-item-right">
                <div class="content">
                  <h2 style={{ margin: "5px 0px" }}>
                    Region Splitting and Merging
                  </h2>
                </div>
                <div className="region-image-zoom">
                  <label>
                    Shared Zoom: <output>{zoomLevel}%</output>
                  </label>
                  <Slider
                    aria-label="Shared image zoom"
                    min={50}
                    max={300}
                    step={10}
                    value={zoomLevel}
                    valueLabelDisplay="auto"
                    onChange={(_, value) => setZoomLevel(Number(value))}
                  />
                </div>
                <div className="input_output">
                  <div id="sampling_area">
                    <Box
                      className="region-result-card"
                      sx={{
                        height: "auto",
                        display: "flex",
                        flexDirection: "column",
                        order: 1,
                        minHeight: 0,
                        marginBottom: 0,
                        flexGrow: 0,
                        border: 1,
                        borderColor: isInputImageAnimationPlaying
                          ? "#1C2A6D"
                          : "#9e9e9ec6",
                        borderRadius: 2,
                        backgroundColor: "#ffffff",

                        boxShadow:
                          isInputImageAnimationPlaying === true
                            ? `0 0 0 3px rgba(28, 42, 109, 0.25),
           0 8px 24px rgba(28, 42, 109, 0.35)`
                            : `
           0 4px 8px rgba(0,0,0,0.15),
           0 8px 16px rgba(0,0,0,0.10),
           0 16px 24px rgba(0,0,0,0.05)
         `,

                        transform: isInputImageAnimationPlaying
                          ? "scale(1.02)"
                          : "scale(1)",

                        transition: "all 0.4s ease-in-out",

                        animation: isInputImageAnimationPlaying
                          ? "highlightPulse 1.2s ease-in-out 2"
                          : "none",

                        "&:hover": {
                          transform: "translateY(-4px)",
                        },
                      }}
                    >
                      <Box
                        sx={{
                          px: 1.5,
                          py: 1,
                          borderBottom: 1,
                          borderColor: "divider",
                          backgroundColor: " #EAF2F9",
                          color: "#1D2A6D",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          minHeight: "44px",
                          boxSizing: "border-box",
                          borderTopLeftRadius: 8,
                          borderTopRightRadius: 8,
                        }}
                      >
                        <h4 style={{ margin: 0, lineHeight: 1.3 }}>Input Image</h4>
                      </Box>
                      <Box
                        className="region-result-viewport"
                        sx={{
                          p: 1,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                        }}
                      >
                        <img
                          id="inputImage"
                          ref={inputImageRef}
                          src={images[selectedImage]}
                          alt="Input Image"
                          style={{
                            maxWidth: "100%",
                            maxHeight: "220px",
                            width: "auto",
                            height: "auto",
                            objectFit: "contain",
                            transform: `scale(${zoomLevel / 100})`,
                            transformOrigin: "center center",
                          }}
                        />
                      </Box>
                    </Box>
                    <Box
                      className="region-result-card"
                      id="output-image-zone"
                      sx={{
                        height: "auto",
                        display: "flex",
                        flexDirection: "column",
                        order: 3,
                        minHeight: 0,
                        marginBottom: 0,
                        flexGrow: 0,
                        border: 1,
                        borderColor: isAnimationPlaying
                          ? "#1C2A6D"
                          : "#9e9e9ec6",
                        borderRadius: 2,
                        backgroundColor: "#ffffff",

                        boxShadow:
                          isAnimationPlaying === true
                            ? `0 0 0 3px rgba(28, 42, 109, 0.25),
           0 8px 24px rgba(28, 42, 109, 0.35)`
                            : `
           0 4px 8px rgba(0,0,0,0.15),
           0 8px 16px rgba(0,0,0,0.10),
           0 16px 24px rgba(0,0,0,0.05)
         `,

                        transform: isAnimationPlaying
                          ? "scale(1.02)"
                          : "scale(1)",

                        transition: "all 0.4s ease-in-out",

                        animation: isAnimationPlaying
                          ? "highlightPulse 1.2s ease-in-out 2"
                          : "none",

                        "&:hover": {
                          transform: "translateY(-4px)",
                        },
                      }}
                    >
                      <Box
                        sx={{
                          px: 1.5,
                          py: 1,
                          borderBottom: 1,
                          borderColor: "divider",
                          backgroundColor: " #EAF2F9",
                          color: "#1D2A6D",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          minHeight: "44px",
                          boxSizing: "border-box",
                          borderTopLeftRadius: 8,
                          borderTopRightRadius: 8,
                        }}
                      >
                        <h4 style={{ margin: 0, lineHeight: 1.3 }}>Final Segmented Output</h4>
                      </Box>
                      <Box
                        className="region-result-viewport"
                        sx={{
                          p: 1,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          height: "220px",
                        }}
                      >
                        <canvas
                          style={{
                            display: isImageProcessed ? "block" : "none",
                            maxWidth: "100%",
                            maxHeight: "220px",
                            height: "auto",
                            imageRendering: "pixelated",
                            transform: `scale(${zoomLevel / 100})`,
                            transformOrigin: "center center",
                          }}
                          id="finalImage"
                        />
                        {!isImageProcessed && (
                          <div className="process-message-container">
                            <div className="placeholder-content">
                              <div className="file-icon">
                                {" "}
                                <svg
                                  viewBox="0 0 24 24"
                                  width="20"
                                  height="20"
                                  stroke="currentColor"
                                  stroke-width="2"
                                  fill="none"
                                  stroke-linecap="round"
                                  stroke-linejoin="round"
                                  class="css-i6dzq1"
                                >
                                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                                  <polyline points="14 2 14 8 20 8"></polyline>
                                  <line x1="16" y1="13" x2="8" y2="13"></line>
                                  <line x1="16" y1="17" x2="8" y2="17"></line>
                                  <polyline points="10 9 9 9 8 9"></polyline>
                                </svg>
                              </div>
                              <p>Process an image to view results.</p>
                            </div>
                          </div>
                        )}
                      </Box>
                    </Box>
                    <Box
                      className="region-result-card"
                      id="segmentation-overlay-zone"
                      sx={{
                        height: "auto",
                        display: "flex",
                        flexDirection: "column",
                        order: 2,
                        minHeight: 0,
                        marginBottom: 0,
                        flexGrow: 0,
                        border: 1,
                        borderColor: isAnimationPlaying
                          ? "#1C2A6D"
                          : "#9e9e9ec6",
                        borderRadius: 2,
                        backgroundColor: "#ffffff",
                        boxShadow:
                          isAnimationPlaying
                            ? `0 0 0 3px rgba(28, 42, 109, 0.25),
           0 8px 24px rgba(28, 42, 109, 0.35)`
                            : `0 4px 8px rgba(0,0,0,0.15),
           0 8px 16px rgba(0,0,0,0.10),
           0 16px 24px rgba(0,0,0,0.05)`,
                        transform: isAnimationPlaying ? "scale(1.02)" : "scale(1)",
                        transition: "all 0.4s ease-in-out",
                        animation: isAnimationPlaying
                          ? "highlightPulse 1.2s ease-in-out 2"
                          : "none",
                        "&:hover": { transform: "translateY(-4px)" },
                      }}
                    >
                      <Box
                        sx={{
                          px: 1.5,
                          py: 1,
                          borderBottom: 1,
                          borderColor: "divider",
                          backgroundColor: "#EAF2F9",
                          color: "#1D2A6D",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          minHeight: "44px",
                          boxSizing: "border-box",
                          borderTopLeftRadius: 8,
                          borderTopRightRadius: 8,
                        }}
                      >
                        <h4 style={{ margin: 0, lineHeight: 1.3 }}>
Ouput after Splitting                        </h4>
                      </Box>
                      <Box
                        className="region-result-viewport"
                        sx={{
                          p: 1,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          height: "220px",
                        }}
                      >
                        <canvas
                          id="overlayImage"
                          style={{
                            display: isImageProcessed ? "block" : "none",
                            maxWidth: "100%",
                            maxHeight: "220px",
                            height: "auto",
                            imageRendering: "pixelated",
                            transform: `scale(${zoomLevel / 100})`,
                            transformOrigin: "center center",
                          }}
                        />
                        {!isImageProcessed && (
                          <div className="process-message-container">
                            <div className="placeholder-content">
                              <p>Process an image to view the overlay.</p>
                            </div>
                          </div>
                        )}
                      </Box>
                    </Box>
                  </div>
                </div>
                {isImageProcessed && statistics && (
                  <Box
                    id="statistics-zone"
                    sx={{
                      mt: 1,
                      p: 2,
                      border: 1,
                      borderColor: "#d9e0ec",
                      borderRadius: 2,
                      backgroundColor: "#ffffff",
                      boxShadow: "0 4px 8px rgba(0,0,0,0.12)",
                    }}
                  >
                    <h3 style={{ margin: "0 0 12px", color: "#1D2A6D" }}>
                      Statistics
                    </h3>
                    <Box
                      sx={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit, minmax(140px, 1fr))",
                        gap: 1.5,
                      }}
                    >
                      {[
                        [
                          "Image size processed",
                          `${statistics.width} × ${statistics.height} px`,
                        ],
                        [
                          "Initial regions after splitting",
                          statistics.initialRegions,
                        ],
                        ["Successful merges", statistics.merges],
                        ["Final regions", statistics.finalRegions],
                      ].map(([label, value]) => (
                        <Box
                          key={label}
                          sx={{
                            p: 1.25,
                            borderRadius: 1,
                            backgroundColor: "#f2f6fb",
                          }}
                        >
                          <div style={{ fontSize: "0.8rem", color: "#5b6785" }}>
                            {label}
                          </div>
                          <strong style={{ color: "#1b2540" }}>{value}</strong>
                        </Box>
                      ))}
                    </Box>
                  </Box>
                )}
                <div className="region-splitting-actions">
                  <Button
                    id="process-button-zone"
                    className="tool_btn"
                    onClick={() => {
                      clearAutomaticProcessTimer();
                      splitAndMerge();
                    }}
                    disabled={isProcessing}
                    variant="contained"
                    sx={{
                      width: "150px",
                      minWidth: "150px",
                      height: "42px",
                      minHeight: "42px",
                      borderRadius: "9999px",
                      color: "#ffffff",
                      backgroundColor: "#1D2A6D",
                      "&:hover": { backgroundColor: "#16235a" },
                      "&.Mui-disabled": {
                        color: "#ffffff",
                        backgroundColor: "#39477f",
                        borderColor: "#39477f",
                        opacity: 1,
                      },
                    }}
                    style={{
                      width: "140px",
                      height: "42px",
                      minHeight: "42px",
                    }}
                  >
                    {isProcessing ? "Processing..." : "Process"}
                    <svg
                      className="icon"
                      viewBox="0 0 30 30"
                      fill="currentColor"
                    >
                      <path d="M 19.664062 0 C 19.423063 0 19.217828 0.17120313 19.173828 0.40820312 L 18.953125 1.5839844 C 18.896125 1.8889844 18.654609 2.1166875 18.349609 2.1796875 C 18.065609 2.2386875 17.785672 2.3123906 17.513672 2.4003906 C 17.218672 2.4963906 16.897313 2.4205469 16.695312 2.1855469 L 15.919922 1.2792969 C 15.762922 1.0962969 15.498062 1.0528281 15.289062 1.1738281 L 14.710938 1.5078125 C 14.502937 1.6278125 14.408281 1.8804219 14.488281 2.1074219 L 14.884766 3.234375 C 14.987766 3.526375 14.893109 3.8437813 14.662109 4.0507812 C 14.447109 4.2437812 14.243781 4.4471094 14.050781 4.6621094 C 13.843781 4.8931094 13.526375 4.9897187 13.234375 4.8867188 L 12.105469 4.4882812 C 11.878469 4.4082812 11.627813 4.5019375 11.507812 4.7109375 L 11.171875 5.2910156 C 11.051875 5.4990156 11.097297 5.764875 11.279297 5.921875 L 11.376953 6.0058594 C 12.559953 6.0258594 13.572016 6.8720625 13.791016 8.0390625 L 13.851562 8.3574219 L 14.060547 8.1113281 C 14.519547 7.5773281 15.162172 7.2869531 15.826172 7.2519531 C 16.722172 5.8969531 18.255 5 20 5 C 22.761 5 25 7.239 25 10 C 25 11.745 24.103047 13.277875 22.748047 14.171875 C 22.713047 14.835875 22.422672 15.4795 21.888672 15.9375 L 21.642578 16.146484 L 21.960938 16.207031 C 23.127938 16.426031 23.974141 17.438094 23.994141 18.621094 L 24.078125 18.71875 C 24.235125 18.90175 24.499984 18.947172 24.708984 18.826172 L 25.289062 18.490234 C 25.497062 18.370234 25.591719 18.119578 25.511719 17.892578 L 25.113281 16.763672 C 25.010281 16.471672 25.106891 16.154266 25.337891 15.947266 C 25.552891 15.754266 25.756219 15.550938 25.949219 15.335938 C 26.156219 15.104938 26.473625 15.010281 26.765625 15.113281 L 27.892578 15.509766 C 28.119578 15.589766 28.372187 15.496109 28.492188 15.287109 L 28.826172 14.707031 C 28.946172 14.499031 28.902703 14.235125 28.720703 14.078125 L 27.814453 13.300781 C 27.579453 13.098781 27.503609 12.777422 27.599609 12.482422 C 27.687609 12.210422 27.761312 11.932438 27.820312 11.648438 C 27.883312 11.344437 28.111016 11.102922 28.416016 11.044922 L 29.591797 10.822266 C 29.828797 10.781266 30 10.576938 30 10.335938 L 30 9.6640625 C 30 9.4230625 29.828797 9.2178281 29.591797 9.1738281 L 28.416016 8.953125 C 28.111016 8.896125 27.883312 8.6546094 27.820312 8.3496094 C 27.761312 8.0656094 27.687609 7.7856719 27.599609 7.5136719 C 27.503609 7.2186719 27.579453 6.8973125 27.814453 6.6953125 L 28.720703 5.9199219 C 28.903703 5.7629219 28.947172 5.4980625 28.826172 5.2890625 L 28.492188 4.7109375 C 28.372187 4.5029375 28.119578 4.4082812 27.892578 4.4882812 L 26.765625 4.8847656 C 26.473625 4.9877656 26.156219 4.8931094 25.949219 4.6621094 C 25.756219 4.4471094 25.552891 4.2437813 25.337891 4.0507812 C 25.106891 3.8437813 25.010281 3.526375 25.113281 3.234375 L 25.511719 2.1054688 C 25.591719 1.8784687 25.498063 1.6278125 25.289062 1.5078125 L 24.708984 1.171875 C 24.500984 1.051875 24.235125 1.0972969 24.078125 1.2792969 L 23.302734 2.1855469 C 23.100734 2.4205469 22.779375 2.4963906 22.484375 2.4003906 C 22.212375 2.3123906 21.932438 2.2386875 21.648438 2.1796875 C 21.344438 2.1166875 21.102922 1.8870312 21.044922 1.5820312 L 20.824219 0.40625 C 20.782219 0.17025 20.576937 0 20.335938 0 L 19.664062 0 z M 10.664062 8 C 10.423063 8 10.217828 8.17025 10.173828 8.40625 L 9.9882812 9.3945312 C 9.9112813 9.8055313 9.5838281 10.108406 9.1738281 10.191406 C 8.8328281 10.260406 8.497875 10.348078 8.171875 10.455078 C 7.775875 10.585078 7.3413125 10.487875 7.0703125 10.171875 L 6.4199219 9.4121094 C 6.2629219 9.2301094 5.9970625 9.1866406 5.7890625 9.3066406 L 5.2109375 9.640625 C 5.0019375 9.760625 4.9082812 10.013234 4.9882812 10.240234 L 5.3242188 11.191406 C 5.4622188 11.585406 5.3305312 12.009109 5.0195312 12.287109 C 4.7625312 12.517109 4.5180625 12.760578 4.2890625 13.017578 C 4.0110625 13.328578 3.5873594 13.460266 3.1933594 13.322266 L 2.2402344 12.988281 C 2.0132344 12.908281 1.7625781 13.002937 1.6425781 13.210938 L 1.3066406 13.789062 C 1.1856406 13.998062 1.2310625 14.262922 1.4140625 14.419922 L 2.1738281 15.070312 C 2.4898281 15.341313 2.5870312 15.775875 2.4570312 16.171875 C 2.3500312 16.497875 2.2623594 16.832828 2.1933594 17.173828 C 2.1103594 17.583828 1.8074844 17.911281 1.3964844 17.988281 L 0.40820312 18.173828 C 0.17120313 18.217828 0 18.423063 0 18.664062 L 0 19.335938 C 0 19.576937 0.17025 19.782172 0.40625 19.826172 L 1.3945312 20.011719 C 1.8055312 20.088719 2.1084062 20.416172 2.1914062 20.826172 C 2.2604063 21.168172 2.3480781 21.502125 2.4550781 21.828125 C 2.5850781 22.224125 2.487875 22.658687 2.171875 22.929688 L 1.4121094 23.580078 C 1.2301094 23.737078 1.1866406 24.002938 1.3066406 24.210938 L 1.640625 24.789062 C 1.760625 24.998062 2.0132344 25.091719 2.2402344 25.011719 L 3.1914062 24.675781 C 3.5854063 24.537781 4.0091094 24.669469 4.2871094 24.980469 C 4.5171094 25.237469 4.7605781 25.481938 5.0175781 25.710938 C 5.3285781 25.988937 5.4602656 26.412641 5.3222656 26.806641 L 4.9882812 27.759766 C 4.9082812 27.986766 5.0029375 28.237422 5.2109375 28.357422 L 5.7890625 28.693359 C 5.9980625 28.814359 6.2629219 28.768937 6.4199219 28.585938 L 7.0703125 27.826172 C 7.3413125 27.510172 7.775875 27.412969 8.171875 27.542969 C 8.497875 27.649969 8.8328281 27.737641 9.1738281 27.806641 C 9.5838281 27.889641 9.9112813 28.192516 9.9882812 28.603516 L 10.173828 29.591797 C 10.217828 29.828797 10.423063 30 10.664062 30 L 11.335938 30 C 11.576938 30 11.782219 29.82875 11.824219 29.59375 L 12.009766 28.605469 C 12.086766 28.194469 12.414219 27.891594 12.824219 27.808594 C 13.166219 27.739594 13.500172 27.651922 13.826172 27.544922 C 14.222172 27.414922 14.656734 27.512125 14.927734 27.828125 L 15.578125 28.587891 C 15.735125 28.769891 15.999031 28.815313 16.207031 28.695312 L 16.787109 28.359375 C 16.996109 28.239375 17.089766 27.988719 17.009766 27.761719 L 16.675781 26.808594 C 16.537781 26.414594 16.669469 25.990891 16.980469 25.712891 C 17.237469 25.482891 17.481938 25.239422 17.710938 24.982422 C 17.988937 24.671422 18.413641 24.539734 18.806641 24.677734 L 19.759766 25.011719 C 19.986766 25.091719 20.237422 24.997062 20.357422 24.789062 L 20.693359 24.210938 C 20.814359 24.001937 20.768937 23.737078 20.585938 23.580078 L 19.826172 22.929688 C 19.510172 22.658688 19.412969 22.224125 19.542969 21.828125 C 19.649969 21.502125 19.737641 21.167172 19.806641 20.826172 C 19.889641 20.416172 20.192516 20.088719 20.603516 20.011719 L 21.591797 19.826172 C 21.828797 19.782172 22 19.576937 22 19.335938 L 22 18.664062 C 22 18.423063 21.82875 18.218781 21.59375 18.175781 L 20.605469 17.990234 C 20.194469 17.913234 19.891594 17.583828 19.808594 17.173828 C 19.739594 16.832828 19.651922 16.497875 19.544922 16.171875 C 19.414922 15.775875 19.512125 15.343266 19.828125 15.072266 L 20.587891 14.421875 C 20.769891 14.264875 20.815313 13.999016 20.695312 13.791016 L 20.359375 13.210938 C 20.239375 13.001937 19.988719 12.908281 19.761719 12.988281 L 18.808594 13.324219 C 18.414594 13.462219 17.990891 13.330531 17.712891 13.019531 C 17.482891 12.762531 17.239422 12.518062 16.982422 12.289062 C 16.671422 12.011063 16.539734 11.587359 16.677734 11.193359 L 17.011719 10.240234 C 17.091719 10.013234 16.997062 9.7625781 16.789062 9.6425781 L 16.210938 9.3066406 C 16.001938 9.1856406 15.737078 9.2310625 15.580078 9.4140625 L 14.929688 10.173828 C 14.658687 10.489828 14.224125 10.587031 13.828125 10.457031 C 13.502125 10.350031 13.167172 10.262359 12.826172 10.193359 C 12.416172 10.110359 12.088719 9.8074844 12.011719 9.3964844 L 11.826172 8.4082031 C 11.782172 8.1712031 11.576937 8 11.335938 8 L 10.664062 8 z M 20 9 A 1 1 0 0 0 19 10 A 1 1 0 0 0 20 11 A 1 1 0 0 0 21 10 A 1 1 0 0 0 20 9 z M 11 13 C 14.314 13 17 15.686 17 19 C 17 22.314 14.314 25 11 25 C 7.686 25 5 22.314 5 19 C 5 15.686 7.686 13 11 13 z M 11 17 C 9.895 17 9 17.895 9 19 C 9 20.105 9.895 21 11 21 C 12.105 21 13 20.105 13 19 C 13 17.895 12.105 17 11 17 z"></path>
                    </svg>
                  </Button>

                  <Button
                    id="print-button-zone"
                    className="tool_btn print_btn"
                    onClick={handlePrint}
                    variant="contained"
                    sx={{
                      borderColor: "#1D2A6D",
                      color: "#1D2A6D",
                      borderRadius: "9999px",
                      backgroundColor: "#eff4fa",
                      "&:hover": { backgroundColor: "#dfe8f3" },
                    }}
                    style={{
                      width: "140px",
                      height: "42px",
                      minHeight: "42px",
                    }}
                  >
                    Print
                    <svg
                      className="icon"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path d="M6 8V5c0-1.1.9-2 2-2h8c1.1 0 2 .9 2 2v3h2c1.1 0 2 .9 2 2v8c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V10c0-1.1.9-2 2-2h2zm2-3h8V5H8v3zM4 10v8h16V10H4zm8 10h-2v2h2v-2z" />
                    </svg>
                  </Button>
                  <Button
                    id="concept-button-zone"
                    className="tool_btn"
                    onClick={exp2}
                    variant="contained"
                    sx={{
                      borderColor: "#1D2A6D",
                      color: "#ffffff",
                      borderRadius: "9999px",
                      backgroundColor: "#1D2A6D",
                      "&:hover": { backgroundColor: "#16235a" },
                    }}
                    style={{
                      width: "140px",
                      height: "42px",
                      minHeight: "42px",
                    }}
                  >
                    Concept
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="white"
                      width="24px"
                      height="24px"
                      viewBox="0 0 24 24"
                    >
                      <path d="M20 3H4c-1.103 0-2 .897-2 2v14c0 1.103.897 2 2 2h16c1.103 0 2-.897 2-2V5c0-1.103-.897-2-2-2zM4 19V5h16l.002 14H4z" />
                      <path d="M6 7h12v2H6zm0 4h12v2H6zm0 4h6v2H6z" />
                    </svg>
                  </Button>
                </div>
                {/* ToastContainer must be placed somewhere in the component tree */}
                <ToastContainer
                  position="bottom-left"
                  autoClose={3500}
                  style={{ zIndex: 1500 }}
                />

                {/* tutor modal */}
                <Tutor />
              </div>
            </div>
          </TabPanel>
        </div>
      </div>
      <Dialog
        open={openSplitModal}
        onClose={handleClose3Modal}
        aria-labelledby="explanation-dialog-title"
        aria-describedby="explanation-dialog-description"
        PaperProps={{
          id: "explanation-dialog",
        }}
      >
        <DialogContent sx={{ padding: "0px", overflow: "clip" }}>
          {openSplitModal && (
            <SplitAndMerge handleClose3Modal={handleClose3Modal} />
          )}
          {/* {SplitAndMerge()} */}
        </DialogContent>
      </Dialog>
    </>
  );
}
