define([], function () {
	var broadcastCallback = null;
	var currentFillColor = '#ed2529';
	var spacing = 55;
	var activeTool = 'draw';
	var isDrawMode = true;
	var isDrawing = false;
	var strokes = [];
	var currentStroke = null;
	var activeGestureStrokes = new Set();
	var activeGestureDots = new Set();
	var dots = [];
	var figures = [];
	var shrinkingFigures = [];
	var completedDots = new Set();

	function darkenColor(colorStr, percent) {
		var r = 0, g = 0, b = 0;
		if (colorStr.indexOf('rgb') !== -1) {
			var parts = colorStr.split("(")[1].split(")")[0].split(",");
			r = parseInt(parts[0]);
			g = parseInt(parts[1]);
			b = parseInt(parts[2]);
		} else if (colorStr[0] === '#') {
			var num = parseInt(colorStr.slice(1), 16);
			r = (num >> 16) & 255;
			g = (num >> 8) & 255;
			b = num & 255;
		} else {
			return colorStr;
		}
		r = Math.floor(r * (1 - percent));
		g = Math.floor(g * (1 - percent));
		b = Math.floor(b * (1 - percent));
		return "rgb(" + r + "," + g + "," + b + ")";
	}

	function serializeStrokes() {
		var serializedStrokes = [];
		for (var i = 0; i < strokes.length; i++) {
			if (strokes[i].isEraseTrail || strokes[i].length < 2) continue;
			var stroke = [];
			for (var j = 0; j < strokes[i].length; j++) {
				stroke.push(dots.indexOf(strokes[i][j]));
			}
			serializedStrokes.push({ path: stroke, fillColor: strokes[i].fillColor });
		}
		return serializedStrokes;
	}

	function serializeFigures() {
		var serializedFigures = [];
		for (var i = 0; i < figures.length; i++) {
			serializedFigures.push({ key: figures[i].key, fillColor: figures[i].fillColor });
		}
		return serializedFigures;
	}

	function deserializeStrokes(serializedStrokes, serializedFigures, isLiveUpdate) {
		if (!serializedStrokes || !Array.isArray(serializedStrokes)) return;
		strokes = [];
		if (serializedStrokes.length === 0) {
			if (!isLiveUpdate) {
				figures = [];
				shrinkingFigures = [];
			}
			updateFigures(serializedFigures || oldColors, false, isLiveUpdate);
			return;
		}
		var oldColors = {};
		for (var i = 0; i < serializedStrokes.length; i++) {
			var strokeData = serializedStrokes[i];
			var pathData = Array.isArray(strokeData) ? strokeData : strokeData.path;
			var fillColor = Array.isArray(strokeData) ? null : strokeData.fillColor;
			var stroke = [];
			for (var j = 0; j < pathData.length; j++) {
				var dotIndex = pathData[j];
				if (dotIndex >= 0 && dotIndex < dots.length) {
					stroke.push(dots[dotIndex]);
				}
			}
			if (stroke.length > 0) {
				stroke.fillColor = fillColor;
				strokes.push(stroke);
				if (fillColor && stroke.length > 2 && stroke[0] === stroke[stroke.length - 1]) {
					var p = [];
					for (var k = 0; k < stroke.length - 1; k++) p.push(dots.indexOf(stroke[k]));
					if (p.length >= 3) {
						var minIdx = 0;
						for (var k = 1; k < p.length; k++) if (p[k] < p[minIdx]) minIdx = k;
						var rotated = p.slice(minIdx).concat(p.slice(0, minIdx));
						oldColors[rotated.join("_")] = fillColor;
					}
				}
			}
		}
		updateFigures(serializedFigures || oldColors, false, isLiveUpdate);
	}

	function broadcastUpdate() {
		if (typeof broadcastCallback === 'function') {
			broadcastCallback();
		}
	}

	function hasUndirectedEdge(dotA, dotB) {
		for (var i = 0; i < strokes.length; i++) {
			var s = strokes[i];
			if (s.isEraseTrail) continue;
			for (var j = 0; j < s.length - 1; j++) {
				if ((s[j] === dotA && s[j + 1] === dotB) || (s[j] === dotB && s[j + 1] === dotA)) {
					return true;
				}
			}
		}
		return false;
	}

	function getNodeToken(node) {
		if (!node) return "";
		if (node.isVirtual && node.nodeId) return node.nodeId;
		return String(dots.indexOf(node));
	}

	function compareNodeTokens(a, b) {
		var aVirt = a.indexOf("x_") === 0;
		var bVirt = b.indexOf("x_") === 0;
		if (!aVirt && !bVirt) return Number(a) - Number(b);
		if (aVirt !== bVirt) return aVirt ? 1 : -1;
		return a < b ? -1 : (a > b ? 1 : 0);
	}

	function makeEdgeKey(tokA, tokB) {
		return compareNodeTokens(tokA, tokB) <= 0 ? (tokA + "|" + tokB) : (tokB + "|" + tokA);
	}

	function updateFigures(savedColors, isErasing, isLiveUpdate) {
		var priorProgressMap = new Map();
		for (var i = 0; i < figures.length; i++) {
			priorProgressMap.set(figures[i].key, figures[i].fillProgress);
		}

		var graphNodes = dots.slice();
		var adj = new Map();
		var dotByPos = new Map();
		for (var i = 0; i < dots.length; i++) {
			adj.set(i, new Set());
			dotByPos.set(Math.round(dots[i].baseX * 10) + "," + Math.round(dots[i].baseY * 10), i);
		}

		var rawEdges = new Set();
		var planarEdges = new Set();
		var rawEdgePairs = [];
		for (var i = 0; i < strokes.length; i++) {
			var s = strokes[i];
			if (s.isEraseTrail) continue;
			for (var j = 0; j < s.length - 1; j++) {
				var u = dots.indexOf(s[j]);
				var v = dots.indexOf(s[j + 1]);
				if (u !== -1 && v !== -1 && u !== v) {
					var rawKey = Math.min(u, v) + "_" + Math.max(u, v);
					if (!rawEdges.has(rawKey)) {
						rawEdges.add(rawKey);
						rawEdgePairs.push([u, v]);
					}
					adj.get(u).add(v);
					adj.get(v).add(u);
					planarEdges.add(makeEdgeKey(String(u), String(v)));
				}
			}
		}

		// Subdivide crossing 1x1 diagonals at a deterministic virtual midpoint so the graph stays planar
		var seenCrossCells = new Set();
		for (var eIdx = 0; eIdx < rawEdgePairs.length; eIdx++) {
			var u = rawEdgePairs[eIdx][0];
			var v = rawEdgePairs[eIdx][1];
			var dx = Math.round((dots[v].baseX - dots[u].baseX) / spacing);
			var dy = Math.round((dots[v].baseY - dots[u].baseY) / spacing);
			if (Math.abs(dx) !== 1 || Math.abs(dy) !== 1) continue;

			var tl, br;
			if (dx === 1 && dy === 1) {
				tl = u; br = v;
			} else if (dx === -1 && dy === -1) {
				tl = v; br = u;
			} else {
				continue;
			}

			var cellKey = tl + "_" + br;
			if (seenCrossCells.has(cellKey)) continue;

			var tr = dotByPos.get(Math.round((dots[tl].baseX + spacing) * 10) + "," + Math.round(dots[tl].baseY * 10));
			var bl = dotByPos.get(Math.round(dots[tl].baseX * 10) + "," + Math.round((dots[tl].baseY + spacing) * 10));
			if (tr === undefined || bl === undefined) continue;
			if (!rawEdges.has(Math.min(tr, bl) + "_" + Math.max(tr, bl))) continue;

			seenCrossCells.add(cellKey);

			adj.get(tl).delete(br);
			adj.get(br).delete(tl);
			adj.get(tr).delete(bl);
			adj.get(bl).delete(tr);
			planarEdges.delete(makeEdgeKey(String(tl), String(br)));
			planarEdges.delete(makeEdgeKey(String(tr), String(bl)));

			var nodeId = "x_" + tl + "_" + br;
			var mIdx = graphNodes.length;
			var mNode = {
				baseX: (dots[tl].baseX + dots[br].baseX) / 2,
				baseY: (dots[tl].baseY + dots[br].baseY) / 2,
				isVirtual: true,
				nodeId: nodeId
			};
			graphNodes.push(mNode);
			adj.set(mIdx, new Set([tl, br, tr, bl]));
			adj.get(tl).add(mIdx);
			adj.get(br).add(mIdx);
			adj.get(tr).add(mIdx);
			adj.get(bl).add(mIdx);

			planarEdges.add(makeEdgeKey(String(tl), nodeId));
			planarEdges.add(makeEdgeKey(String(br), nodeId));
			planarEdges.add(makeEdgeKey(String(tr), nodeId));
			planarEdges.add(makeEdgeKey(String(bl), nodeId));
		}

		var nodeCount = graphNodes.length;
		while (true) {
			var pruned = false;
			for (var u = 0; u < nodeCount; u++) {
				var neighbors = adj.get(u);
				if (neighbors && neighbors.size === 1) {
					var v = Array.from(neighbors)[0];
					neighbors.delete(v);
					if (adj.has(v)) adj.get(v).delete(u);
					pruned = true;
				}
			}
			if (!pruned) break;
		}

		var adjList = [];
		for (var i = 0; i < nodeCount; i++) {
			var neighbors = Array.from(adj.get(i));
			var uDot = graphNodes[i];
			neighbors.sort(function (a, b) {
				var aDot = graphNodes[a];
				var bDot = graphNodes[b];
				var angleA = Math.atan2(aDot.baseY - uDot.baseY, aDot.baseX - uDot.baseX);
				var angleB = Math.atan2(bDot.baseY - uDot.baseY, bDot.baseX - uDot.baseX);
				return angleA - angleB;
			});
			adjList.push(neighbors);
		}

		var visitedEdges = new Set();
		var foundFaces = [];

		for (var u = 0; u < nodeCount; u++) {
			var neighbors = adjList[u];
			for (var n = 0; n < neighbors.length; n++) {
				var v = neighbors[n];
				var edgeKey = u + "_" + v;
				if (visitedEdges.has(edgeKey)) continue;

				var currU = u;
				var currV = v;
				var cycleIndices = [currU];
				var validCycle = true;

				while (true) {
					visitedEdges.add(currU + "_" + currV);
					if (currV === u) {
						break;
					}
					cycleIndices.push(currV);

					var nextNeighbors = adjList[currV];
					var idx = nextNeighbors.indexOf(currU);
					if (idx === -1) {
						validCycle = false;
						break;
					}
					var k = nextNeighbors.length;
					var nextV = nextNeighbors[(idx - 1 + k) % k];

					currU = currV;
					currV = nextV;

					if (cycleIndices.length > nodeCount + 2) {
						validCycle = false;
						break;
					}
				}

				if (validCycle && cycleIndices.length >= 3) {
					var area = 0;
					for (var k = 0; k < cycleIndices.length; k++) {
						var d1 = graphNodes[cycleIndices[k]];
						var d2 = graphNodes[cycleIndices[(k + 1) % cycleIndices.length]];
						area += (d1.baseX * d2.baseY - d2.baseX * d1.baseY);
					}
					if (area > 0) {
						foundFaces.push(cycleIndices);
					}
				}
			}
		}

		var allOldFigures = figures.slice();
		var unmatchedOldFigures = new Map();
		for (var i = 0; i < figures.length; i++) {
			unmatchedOldFigures.set(figures[i].key, figures[i]);
		}

		var savedColorsMap = null;
		if (savedColors) {
			if (Array.isArray(savedColors)) {
				savedColorsMap = new Map();
				for (var i = 0; i < savedColors.length; i++) {
					savedColorsMap.set(savedColors[i].key, savedColors[i].fillColor);
				}
			} else if (typeof savedColors === 'object') {
				savedColorsMap = new Map(Object.entries(savedColors));
			}
		}

		var newFigures = [];
		var seenKeys = new Set();
		var unmatchedNewFaces = [];

		for (var i = 0; i < foundFaces.length; i++) {
			var faceIndices = foundFaces[i];
			var faceTokens = [];
			for (var k = 0; k < faceIndices.length; k++) {
				var gNode = graphNodes[faceIndices[k]];
				faceTokens.push(gNode.isVirtual ? gNode.nodeId : String(faceIndices[k]));
			}
			var minIdx = 0;
			for (var k = 1; k < faceTokens.length; k++) {
				if (compareNodeTokens(faceTokens[k], faceTokens[minIdx]) < 0) minIdx = k;
			}
			var rotatedIndices = faceIndices.slice(minIdx).concat(faceIndices.slice(0, minIdx));
			var rotatedTokens = faceTokens.slice(minIdx).concat(faceTokens.slice(0, minIdx));
			var key = rotatedTokens.join("_");

			if (seenKeys.has(key)) continue;
			seenKeys.add(key);

			var faceDots = [];
			for (var k = 0; k < rotatedIndices.length; k++) {
				faceDots.push(graphNodes[rotatedIndices[k]]);
			}

			if (unmatchedOldFigures.has(key)) {
				newFigures.push(unmatchedOldFigures.get(key));
				unmatchedOldFigures.delete(key);
			} else {
				unmatchedNewFaces.push({
					dots: faceDots,
					key: key,
					tokens: new Set(rotatedTokens)
				});
			}
		}

		var oldList = Array.from(unmatchedOldFigures.values());
		var bestInherit = new Map();
		var anyErased = false;

		for (var o = 0; o < oldList.length; o++) {
			var oldFig = oldList[o];
			var intact = true;
			for (var k = 0; k < oldFig.dots.length; k++) {
				var dA = oldFig.dots[k];
				var dB = oldFig.dots[(k + 1) % oldFig.dots.length];
				var tokU = getNodeToken(dA);
				var tokV = getNodeToken(dB);
				var edgeExists = planarEdges.has(makeEdgeKey(tokU, tokV));
				if (!edgeExists && !dA.isVirtual && !dB.isVirtual) {
					var rU = dots.indexOf(dA);
					var rV = dots.indexOf(dB);
					if (rU !== -1 && rV !== -1) {
						edgeExists = rawEdges.has(Math.min(rU, rV) + "_" + Math.max(rU, rV));
					}
				}
				if (!edgeExists) {
					intact = false;
					break;
				}
			}
			if (!intact) {
				continue;
			}

			var maxOverlap = 0;
			for (var n = 0; n < unmatchedNewFaces.length; n++) {
				var newFace = unmatchedNewFaces[n];
				var count = 0;
				for (var d = 0; d < oldFig.dots.length; d++) {
					var tok = getNodeToken(oldFig.dots[d]);
					if (newFace.tokens.has(tok)) count++;
				}
				if (count > maxOverlap) maxOverlap = count;
			}

			if (maxOverlap >= Math.ceil(oldFig.dots.length / 2)) {
				for (var n = 0; n < unmatchedNewFaces.length; n++) {
					var newFace = unmatchedNewFaces[n];
					var count = 0;
					for (var d = 0; d < oldFig.dots.length; d++) {
						var tok = getNodeToken(oldFig.dots[d]);
						if (newFace.tokens.has(tok)) count++;
					}
					if (count === maxOverlap && !bestInherit.has(newFace.key)) {
						bestInherit.set(newFace.key, {
							color: oldFig.fillColor,
							progress: oldFig.fillProgress !== undefined ? oldFig.fillProgress : 1500,
							outerColor: oldFig.outerColor,
							oldKey: oldFig.key,
							noFill: oldFig.noFill
						});
					}
				}
			}
		}

		for (var n = 0; n < unmatchedNewFaces.length; n++) {
			var newFace = unmatchedNewFaces[n];
			var color = currentFillColor;
			var progress = 0;
			var outerColor = null;
			var noFill = false;
			var cX = 0, cY = 0;
			for (var d = 0; d < newFace.dots.length; d++) {
				cX += newFace.dots[d].baseX;
				cY += newFace.dots[d].baseY;
			}
			cX /= newFace.dots.length;
			cY /= newFace.dots.length;

			if (isErasing) {
				color = null;
				noFill = true;
			} else if (priorProgressMap.has(newFace.key)) {
				progress = priorProgressMap.get(newFace.key);
				if (savedColorsMap && savedColorsMap.has(newFace.key)) {
					color = savedColorsMap.get(newFace.key);
				}
			} else if (bestInherit.has(newFace.key)) {
				var inherited = bestInherit.get(newFace.key);
				color = inherited.color;
				progress = inherited.progress;
				if (inherited.outerColor) outerColor = inherited.outerColor;
				noFill = inherited.noFill || false;
				if (savedColorsMap && savedColorsMap.has(newFace.key)) {
					color = savedColorsMap.get(newFace.key);
				}
			} else if (savedColorsMap && savedColorsMap.has(newFace.key)) {
				color = savedColorsMap.get(newFace.key);
				progress = isLiveUpdate ? 0 : 1500;
			} else {
				color = currentFillColor;
				progress = 0;
			}

			if (!noFill && color && progress < 1500) {
				var faceArea = getPolygonArea(newFace.dots);
				var minEnclosingArea = Infinity;
				var bestOldF = null;
				for (var k = 0; k < allOldFigures.length; k++) {
					var oldF = allOldFigures[k];
					var oldArea = getPolygonArea(oldF.dots);
					if (!oldF.noFill && oldF.fillColor && oldF.dots && oldF.dots.length >= 3) {
						if (oldArea > faceArea + 1 && oldArea < minEnclosingArea && isFigureInside(newFace.dots, oldF.dots)) {
							minEnclosingArea = oldArea;
							bestOldF = oldF;
						}
					}
				}
				if (bestOldF) {
					outerColor = bestOldF.fillColor;
				}
			}
			var faceClosePt = newFace.dots[newFace.dots.length - 1];
			var recentStroke = currentStroke || (strokes.length > 0 ? strokes[strokes.length - 1] : null);
			if (recentStroke && recentStroke.length >= 2) {
				var foundCloseEdge = false;
				for (var j = recentStroke.length - 2; j >= 0; j--) {
					var dA = recentStroke[j], dB = recentStroke[j + 1];
					var idxA = newFace.dots.indexOf(dA), idxB = newFace.dots.indexOf(dB);
					if (idxA !== -1 && idxB !== -1) {
						if (Math.abs(idxA - idxB) === 1 || Math.abs(idxA - idxB) === newFace.dots.length - 1) {
							faceClosePt = {
								baseX: (dA.baseX + dB.baseX) / 2,
								baseY: (dA.baseY + dB.baseY) / 2
							};
							foundCloseEdge = true;
							break;
						}
					} else if (idxA !== -1 || idxB !== -1) {
						var midX = (dA.baseX + dB.baseX) / 2;
						var midY = (dA.baseY + dB.baseY) / 2;
						for (var vIdx = 0; vIdx < newFace.dots.length; vIdx++) {
							var vn = newFace.dots[vIdx];
							if (vn.isVirtual && Math.abs(vn.baseX - midX) < 1 && Math.abs(vn.baseY - midY) < 1) {
								faceClosePt = { baseX: vn.baseX, baseY: vn.baseY };
								foundCloseEdge = true;
								break;
							}
						}
						if (foundCloseEdge) break;
					}
				}
			}
			var faceMaxDist = 0;
			for (var d = 0; d < newFace.dots.length; d++) {
				var dx = newFace.dots[d].baseX - faceClosePt.baseX;
				var dy = newFace.dots[d].baseY - faceClosePt.baseY;
				var dist = Math.sqrt(dx * dx + dy * dy);
				if (dist > faceMaxDist) faceMaxDist = dist;
			}
			newFigures.push({
				dots: newFace.dots,
				key: newFace.key,
				fillColor: color,
				fillProgress: progress,
				maxDist: faceMaxDist,
				outerColor: outerColor,
				noFill: noFill,
				closePt: faceClosePt
			});
		}

		newFigures.sort(function (a, b) {
			var areaA = 0, areaB = 0;
			for (var k = 0; k < a.dots.length; k++) {
				var d1 = a.dots[k], d2 = a.dots[(k + 1) % a.dots.length];
				areaA += (d1.baseX * d2.baseY - d2.baseX * d1.baseY);
			}
			for (var k = 0; k < b.dots.length; k++) {
				var d1 = b.dots[k], d2 = b.dots[(k + 1) % b.dots.length];
				areaB += (d1.baseX * d2.baseY - d2.baseX * d1.baseY);
			}
			return Math.abs(areaB) - Math.abs(areaA);
		});

		for (var i = 0; i < newFigures.length; i++) {
			var fig = newFigures[i];
			if (!fig.noFill && fig.fillColor) {
				var cX = 0, cY = 0;
				for (var d = 0; d < fig.dots.length; d++) {
					cX += fig.dots[d].baseX;
					cY += fig.dots[d].baseY;
				}
				cX /= fig.dots.length;
				cY /= fig.dots.length;

				var figArea = getPolygonArea(fig.dots);
				var minEnclosingArea = Infinity;
				var bestLargerFig = null;
				for (var j = 0; j < newFigures.length; j++) {
					if (i === j) continue;
					var largerFig = newFigures[j];
					var largerArea = getPolygonArea(largerFig.dots);
					if (!largerFig.noFill && largerFig.fillColor && largerFig.dots && largerFig.dots.length >= 3) {
						if (largerArea > figArea + 1 && largerArea < minEnclosingArea && isFigureInside(fig.dots, largerFig.dots)) {
							minEnclosingArea = largerArea;
							bestLargerFig = largerFig;
						}
					}
				}
				if (bestLargerFig) {
					fig.outerColor = bestLargerFig.fillColor;
				}
			}
		}

		var survivingKeys = new Set();
		for (var i = 0; i < newFigures.length; i++) {
			survivingKeys.add(newFigures[i].key);
		}
		var inheritedOldKeys = new Set();
		bestInherit.forEach(function (val) {
			if (val.oldKey) inheritedOldKeys.add(val.oldKey);
		});

		for (var i = 0; i < figures.length; i++) {
			var oldFig = figures[i];
			if (!survivingKeys.has(oldFig.key) && !inheritedOldKeys.has(oldFig.key)) {
				if ((isErasing || isLiveUpdate) && oldFig.fillProgress > 0) {
					var missingEdgePt = null;
					if (isErasing && currentStroke && currentStroke.length >= 2) {
						for (var j = 0; j < currentStroke.length - 1; j++) {
							var eA = currentStroke[j], eB = currentStroke[j + 1];
							for (var k = 0; k < oldFig.dots.length; k++) {
								var fA = oldFig.dots[k], fB = oldFig.dots[(k + 1) % oldFig.dots.length];
								if ((eA === fA && eB === fB) || (eA === fB && eB === fA)) {
									missingEdgePt = {
										baseX: (fA.baseX + fB.baseX) / 2,
										baseY: (fA.baseY + fB.baseY) / 2
									};
									break;
								}
							}
							if (missingEdgePt) break;
						}
					}
					if (!missingEdgePt) {
						for (var k = 0; k < oldFig.dots.length; k++) {
							var fA = oldFig.dots[k];
							var fB = oldFig.dots[(k + 1) % oldFig.dots.length];
							var edgePresent = planarEdges.has(makeEdgeKey(getNodeToken(fA), getNodeToken(fB)));
							if (!edgePresent) {
								missingEdgePt = {
									baseX: (fA.baseX + fB.baseX) / 2,
									baseY: (fA.baseY + fB.baseY) / 2
								};
								break;
							}
						}
					}

					if (missingEdgePt) {
						var alreadyShrinking = false;
						for (var sIdx = 0; sIdx < shrinkingFigures.length; sIdx++) {
							if (shrinkingFigures[sIdx].key === oldFig.key) {
								alreadyShrinking = true;
								break;
							}
						}
						if (!alreadyShrinking) {
							var shrinkClosePt = missingEdgePt;
							var maxDist = 0;
							for (var d = 0; d < oldFig.dots.length; d++) {
								var dx = oldFig.dots[d].baseX - shrinkClosePt.baseX;
								var dy = oldFig.dots[d].baseY - shrinkClosePt.baseY;
								var dist = Math.sqrt(dx * dx + dy * dy);
								if (dist > maxDist) maxDist = dist;
							}
							shrinkingFigures.push({
								dots: oldFig.dots.slice(),
								key: oldFig.key,
								fillColor: oldFig.fillColor,
								fillProgress: Math.min(oldFig.fillProgress, maxDist),
								maxDist: maxDist,
								outerColor: null,
								closePt: shrinkClosePt,
								shrinking: true
							});
						}
					}
				}
			}
		}

		figures = newFigures;
	}

	function getPolygonArea(polyDots) {
		if (!polyDots || polyDots.length < 3) return 0;
		var area = 0;
		for (var k = 0; k < polyDots.length; k++) {
			var d1 = polyDots[k], d2 = polyDots[(k + 1) % polyDots.length];
			area += (d1.baseX * d2.baseY - d2.baseX * d1.baseY);
		}
		return Math.abs(area) / 2;
	}

	function isPointInPolygon(ptX, ptY, polyDots) {
		if (polyDots.length < 3) return false;
		var isInside = false;
		for (var k = 0, l = polyDots.length - 1; k < polyDots.length; l = k++) {
			var xi = polyDots[k].baseX, yi = polyDots[k].baseY;
			var xj = polyDots[l].baseX, yj = polyDots[l].baseY;
			var intersect = ((yi > ptY) != (yj > ptY)) && (ptX < (xj - xi) * (ptY - yi) / (yj - yi) + xi);
			if (intersect) isInside = !isInside;
		}
		return isInside;
	}

	function isFigureInside(innerFigDots, outerFigDots) {
		if (!innerFigDots || !outerFigDots || innerFigDots.length < 3 || outerFigDots.length < 3) return false;
		for (var d = 0; d < innerFigDots.length; d++) {
			var pt = innerFigDots[d];
			if (!isPointInPolygon(pt.baseX, pt.baseY, outerFigDots)) {
				var onEdge = false;
				for (var k = 0; k < outerFigDots.length; k++) {
					var p1 = outerFigDots[k];
					var p2 = outerFigDots[(k + 1) % outerFigDots.length];
					var distP1P2 = Math.sqrt(Math.pow(p1.baseX - p2.baseX, 2) + Math.pow(p1.baseY - p2.baseY, 2));
					var distPtP1 = Math.sqrt(Math.pow(pt.baseX - p1.baseX, 2) + Math.pow(pt.baseY - p1.baseY, 2));
					var distPtP2 = Math.sqrt(Math.pow(pt.baseX - p2.baseX, 2) + Math.pow(pt.baseY - p2.baseY, 2));
					if (Math.abs((distPtP1 + distPtP2) - distP1P2) < 0.1) {
						onEdge = true;
						break;
					}
				}
				if (!onEdge) return false;
			}
		}
		return true;
	}

	function eraseSegment(dotA, dotB) {
		var erasedAny = false;
		for (var i = strokes.length - 1; i >= 0; i--) {
			var s = strokes[i];
			if (s === currentStroke || s.isEraseTrail) continue;

			var segmentsRemoved = false;
			var fragments = [];
			var currentFrag = [s[0]];

			for (var k = 0; k < s.length - 1; k++) {
				var match = (s[k] === dotA && s[k + 1] === dotB) ||
					(s[k] === dotB && s[k + 1] === dotA);
				if (match) {
					if (currentFrag.length >= 2) {
						currentFrag.fillColor = s.fillColor;
						fragments.push(currentFrag);
					}
					currentFrag = [s[k + 1]];
					segmentsRemoved = true;
				} else {
					currentFrag.push(s[k + 1]);
				}
			}

			if (segmentsRemoved) {
				if (currentFrag.length >= 2) {
					currentFrag.fillColor = s.fillColor;
					fragments.push(currentFrag);
				}
				strokes.splice.apply(strokes, [i, 1].concat(fragments));
				erasedAny = true;
			}
		}
		return erasedAny;
	}

	function addPointToStroke(mx, my) {
		if (!isDrawMode || !currentStroke) return;

		var minDist = Infinity;
		var nearestDot = null;
		for (var i = 0; i < dots.length; i++) {
			var dx = mx - dots[i].baseX;
			var dy = my - dots[i].baseY;
			var dist = Math.sqrt(dx * dx + dy * dy);
			if (dist < minDist) {
				minDist = dist;
				nearestDot = dots[i];
			}
		}

		if (nearestDot && minDist < 27.5) {
			if (currentStroke.length > 0) {
				var lastPt = currentStroke[currentStroke.length - 1];
				if (lastPt === nearestDot) {
					return;
				}

				var dxGrid = Math.round((nearestDot.baseX - lastPt.baseX) / spacing);
				var dyGrid = Math.round((nearestDot.baseY - lastPt.baseY) / spacing);
				var absDx = Math.abs(dxGrid);
				var absDy = Math.abs(dyGrid);

				if (absDx !== 0 && absDy !== 0 && absDx !== absDy) {
					return;
				}

				var steps = Math.max(absDx, absDy);
				var addedAny = false;
				for (var i = 1; i <= steps; i++) {
					var interpX = lastPt.baseX + (dxGrid * spacing) * (i / steps);
					var interpY = lastPt.baseY + (dyGrid * spacing) * (i / steps);

					for (var j = 0; j < dots.length; j++) {
						if (Math.abs(interpX - dots[j].baseX) < 1 && Math.abs(interpY - dots[j].baseY) < 1) {
							var latestDot = currentStroke[currentStroke.length - 1];
							if (latestDot !== dots[j]) {
								if (currentStroke.isEraseTrail) {
									currentStroke.push(dots[j]);
									activeGestureDots.add(dots[j]);
								} else if (!hasUndirectedEdge(latestDot, dots[j])) {
									currentStroke.push(dots[j]);
									activeGestureDots.add(dots[j]);
									addedAny = true;
								} else {
									if (currentStroke.length < 2) {
										currentStroke[0] = dots[j];
									} else {
										currentStroke = [dots[j]];
										currentStroke.fillColor = currentFillColor;
										strokes.push(currentStroke);
										activeGestureStrokes.add(currentStroke);
									}
									activeGestureDots.add(dots[j]);
								}
							}
							break;
						}
					}
				}
				if (!currentStroke.isEraseTrail && addedAny) {
					updateFigures();
					broadcastUpdate();
				}
				return;
			}

			currentStroke.push(nearestDot);
			activeGestureDots.add(nearestDot);
			if (!currentStroke.isEraseTrail) {
				updateFigures();
			}
		}
	}

	function drawBehindDots(ctx) {
		if (!ctx) return;

		for (var i = 0; i < dots.length; i++) {
			dots[i].insideClosedFigure = null;
		}

		for (var f = 0; f < figures.length; f++) {
			var fig = figures[f];
			for (var d = 0; d < dots.length; d++) {
				var ptX = dots[d].baseX;
				var ptY = dots[d].baseY;
				var isInside = false;
				for (var k = 0, l = fig.dots.length - 1; k < fig.dots.length; l = k++) {
					var xi = fig.dots[k].baseX, yi = fig.dots[k].baseY;
					var xj = fig.dots[l].baseX, yj = fig.dots[l].baseY;
					var intersect = ((yi > ptY) != (yj > ptY)) && (ptX < (xj - xi) * (ptY - yi) / (yj - yi) + xi);
					if (intersect) isInside = !isInside;
				}
				if (isInside) {
					dots[d].insideClosedFigure = fig;
				}
			}
		}

		completedDots.clear();
		for (var i = 0; i < strokes.length; i++) {
			if (isDrawing && (strokes[i] === currentStroke || activeGestureStrokes.has(strokes[i]))) {
				continue;
			}
			if (strokes[i].length < 2 || strokes[i].isEraseTrail) {
				continue;
			}
			for (var j = 0; j < strokes[i].length; j++) {
				completedDots.add(strokes[i][j]);
			}
		}

		if (isDrawing) {
			activeGestureDots.forEach(function (d) {
				completedDots.delete(d);
			});
		}

		for (var i = shrinkingFigures.length - 1; i >= 0; i--) {
			var shrinkMaxD = shrinkingFigures[i].maxDist || shrinkingFigures[i].fillProgress || 150;
			var shrinkStep = Math.max(1.5, Math.min(12, shrinkMaxD / 35));
			shrinkingFigures[i].fillProgress -= shrinkStep;
			if (shrinkingFigures[i].fillProgress <= 0) {
				shrinkingFigures.splice(i, 1);
			}
		}

		var allRenderFigures = figures.concat(shrinkingFigures);
		allRenderFigures.sort(function (a, b) {
			var areaA = 0, areaB = 0;
			for (var k = 0; k < a.dots.length; k++) {
				var d1 = a.dots[k], d2 = a.dots[(k + 1) % a.dots.length];
				areaA += (d1.baseX * d2.baseY - d2.baseX * d1.baseY);
			}
			for (var k = 0; k < b.dots.length; k++) {
				var d1 = b.dots[k], d2 = b.dots[(k + 1) % b.dots.length];
				areaB += (d1.baseX * d2.baseY - d2.baseX * d1.baseY);
			}
			return Math.abs(areaB) - Math.abs(areaA);
		});

		for (var i = 0; i < allRenderFigures.length; i++) {
			var fig = allRenderFigures[i];
			if (fig.fillProgress === undefined) fig.fillProgress = 0;

			if (!fig.noFill && fig.fillColor && fig.fillProgress < 1500) {
				var cX = 0, cY = 0;
				for (var d = 0; d < fig.dots.length; d++) {
					cX += fig.dots[d].baseX;
					cY += fig.dots[d].baseY;
				}
				cX /= fig.dots.length;
				cY /= fig.dots.length;

				var figArea = getPolygonArea(fig.dots);
				var minEnclosingArea = Infinity;
				var bestLargerFig = null;
				for (var j = 0; j < allRenderFigures.length; j++) {
					if (i === j) continue;
					var largerFig = allRenderFigures[j];
					var largerArea = getPolygonArea(largerFig.dots);
					if (!largerFig.noFill && largerFig.fillColor && largerFig.dots && largerFig.dots.length >= 3) {
						if (largerArea > figArea + 1 && largerArea < minEnclosingArea && isFigureInside(fig.dots, largerFig.dots)) {
							minEnclosingArea = largerArea;
							bestLargerFig = largerFig;
						}
					}
				}
				if (bestLargerFig) {
					fig.outerColor = bestLargerFig.fillColor;
				}
			}

			if (!fig.shrinking && !fig.noFill && fig.fillColor && fig.fillProgress < 1500) {
				if (fig.maxDist === undefined) {
					var maxD = 0;
					var cPt = fig.closePt || (fig.dots && fig.dots[0]);
					if (cPt && fig.dots) {
						for (var d = 0; d < fig.dots.length; d++) {
							var dx = fig.dots[d].baseX - cPt.baseX;
							var dy = fig.dots[d].baseY - cPt.baseY;
							var dist = Math.sqrt(dx * dx + dy * dy);
							if (dist > maxD) maxD = dist;
						}
					}
					fig.maxDist = maxD || 150;
				}
				var targetD = fig.maxDist + 5;
				var step = Math.max(1.5, Math.min(12, targetD / 35));
				fig.fillProgress += step;
				if (fig.fillProgress >= targetD) {
					fig.fillProgress = 1500;
				}
			}

			if (!fig.shrinking && !fig.noFill && fig.fillColor && fig.fillProgress >= 1500) {
				ctx.beginPath();
				ctx.moveTo(fig.dots[0].baseX, fig.dots[0].baseY);
				for (var j = 1; j < fig.dots.length; j++) {
					ctx.lineTo(fig.dots[j].baseX, fig.dots[j].baseY);
				}
				ctx.closePath();
				ctx.fillStyle = fig.fillColor;
				ctx.fill();
			} else if (fig.fillProgress > 0 && !fig.noFill && fig.fillColor) {
				ctx.save();
				ctx.beginPath();
				ctx.moveTo(fig.dots[0].baseX, fig.dots[0].baseY);
				for (var j = 1; j < fig.dots.length; j++) {
					ctx.lineTo(fig.dots[j].baseX, fig.dots[j].baseY);
				}
				ctx.closePath();

				if (!fig.shrinking && fig.outerColor) {
					ctx.fillStyle = fig.outerColor;
					ctx.fill();
				}
				ctx.clip();
				var closePt = fig.closePt || fig.dots[0];
				ctx.beginPath();
				ctx.arc(closePt.baseX, closePt.baseY, fig.fillProgress, 0, Math.PI * 2);
				ctx.fillStyle = fig.fillColor;
				ctx.fill();

				ctx.restore();
			}
		}

		for (var i = strokes.length - 1; i >= 0; i--) {
			if (strokes[i].isEraseTrail && (!isDrawing || strokes[i] !== currentStroke)) {
				strokes.splice(i, 1);
			}
		}

		for (var i = 0; i < strokes.length; i++) {
			var stroke = strokes[i];
			if (stroke.length < 2) continue;
			ctx.beginPath();
			ctx.moveTo(stroke[0].baseX, stroke[0].baseY);
			for (var j = 1; j < stroke.length; j++) {
				ctx.lineTo(stroke[j].baseX, stroke[j].baseY);
			}
			ctx.strokeStyle = (isDrawing && stroke === currentStroke && stroke.isEraseTrail) ? '#808080' : '#282828';
			ctx.lineWidth = 8;
			ctx.lineCap = 'round';
			ctx.lineJoin = 'round';
			ctx.stroke();
		}
	}

	function stopDrawing() {
		if (isDrawing) {
			isDrawing = false;
			var erasedAny = false;
			if (currentStroke && currentStroke.isEraseTrail && currentStroke.length >= 2) {
				for (var k = 0; k < currentStroke.length - 1; k++) {
					if (eraseSegment(currentStroke[k], currentStroke[k + 1])) {
						erasedAny = true;
					}
				}
			}
			if (currentStroke && (currentStroke.length < 2 || currentStroke.isEraseTrail)) {
				var idx = strokes.indexOf(currentStroke);
				if (idx !== -1) strokes.splice(idx, 1);
			}
			for (var i = strokes.length - 1; i >= 0; i--) {
				if (strokes[i].isEraseTrail || strokes[i].length < 2) strokes.splice(i, 1);
			}
			currentStroke = null;
			activeGestureStrokes.clear();
			activeGestureDots.clear();
			if (erasedAny) {
				updateFigures(null, true);
				broadcastUpdate();
			} else if (activeTool !== 'erase') {
				broadcastUpdate();
			}
		}
	}

	var DrawMode = {
		init: function (sharedDots, onBroadcast, initialFillColor) {
			dots = sharedDots;
			broadcastCallback = onBroadcast;
			if (initialFillColor) currentFillColor = initialFillColor;
			this.setTool('draw');
		},
		onMouseDown: function (x, y) {
			if (isDrawing) {
				stopDrawing();
			}
			isDrawing = true;
			activeGestureStrokes.clear();
			activeGestureDots.clear();
			if (isDrawMode) {
				currentStroke = [];
				currentStroke.fillColor = (activeTool === 'erase') ? '#808080' : currentFillColor;
				if (activeTool === 'erase') currentStroke.isEraseTrail = true;
				strokes.push(currentStroke);
				activeGestureStrokes.add(currentStroke);
				addPointToStroke(x, y);
			}
		},
		onMouseMove: function (newX, newY, prevX, prevY) {
			if (isDrawing && isDrawMode) {
				if (prevX !== -1000) {
					var dx = newX - prevX;
					var dy = newY - prevY;
					var dist = Math.sqrt(dx * dx + dy * dy);
					var steps = Math.ceil(dist / 5);
					for (var i = 1; i <= steps; i++) {
						var interpX = prevX + dx * (i / steps);
						var interpY = prevY + dy * (i / steps);
						addPointToStroke(interpX, interpY);
					}
				} else {
					addPointToStroke(newX, newY);
				}
			}
		},
		onMouseUp: function () {
			stopDrawing();
		},
		drawBehindDots: function (ctx) {
			drawBehindDots(ctx);
		},
		isDotCompleted: function (dot) {
			return completedDots.has(dot);
		},
		isDrawingActive: function () {
			return isDrawing;
		},
		getDotColor: function (dot) {
			var dotRenderColor = null;
			var isOnBoundary = false;
			var boundaryStroke = null;

			if (isDrawing && currentStroke && activeGestureDots.has(dot) && currentStroke.fillColor) {
				dotRenderColor = currentStroke.fillColor;
			}

			for (var s = strokes.length - 1; s >= 0; s--) {
				if (strokes[s].isEraseTrail) continue;
				if (strokes[s].indexOf(dot) !== -1) {
					isOnBoundary = true;
					boundaryStroke = strokes[s];
					break;
				}
			}

			if (isOnBoundary && !(isDrawing && activeGestureDots.has(dot)) && boundaryStroke !== currentStroke && !activeGestureStrokes.has(boundaryStroke)) {
				for (var f = 0; f < figures.length; f++) {
					var fig = figures[f];
					if (fig.dots.indexOf(dot) !== -1) {
						var closePt = fig.closePt || fig.dots[0];
						var distToClosePt = Math.sqrt(Math.pow(dot.baseX - closePt.baseX, 2) + Math.pow(dot.baseY - closePt.baseY, 2));
						if (fig.fillProgress >= distToClosePt) {
							dotRenderColor = '#282828';
							break;
						}
					}
				}
			}

			if (!dotRenderColor && !isOnBoundary && dot.insideClosedFigure && dot.insideClosedFigure.fillColor) {
				dotRenderColor = darkenColor(dot.insideClosedFigure.fillColor, 0.4);
			}
			return dotRenderColor;
		},
		setFillColor: function (color) {
			currentFillColor = color;
		},
		setTool: function (tool) {
			stopDrawing();
			activeTool = tool;
			isDrawMode = true;
		},
		clear: function () {
			isDrawing = false;
			strokes = [];
			currentStroke = null;
			activeGestureStrokes.clear();
			activeGestureDots.clear();
			figures = [];
			shrinkingFigures = [];
			updateFigures();
			shrinkingFigures = [];
		},
		stopDrawing: function () {
			stopDrawing();
		},
		serialize: function () {
			return {
				strokes: serializeStrokes(),
				figures: serializeFigures()
			};
		},
		deserialize: function (strokesData, figuresData, isLiveUpdate) {
			deserializeStrokes(strokesData, figuresData, isLiveUpdate);
		}
	};

	return DrawMode;
});