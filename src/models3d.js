(function (globalScope) {
  'use strict';

  const Config = typeof require === 'function' ? require('./config') : globalScope.__G.config;
  const ModelLoaderMod = typeof require === 'function' ? require('./modelLoader3d') : (globalScope.__G && globalScope.__G.modelLoader3d);

  function setShadow(obj, cast, receive) {
    obj.traverse((child) => {
      if (child.isMesh) {
        if (cast != null) child.castShadow = cast;
        if (receive != null) child.receiveShadow = receive;
      }
    });
    return obj;
  }

  // =========================================================================
  // 1. TRUE 3D ARTICULATED CHICKENS (All 6 breeds + Rooster + Fluffy Chick)
  // =========================================================================
  function createChicken3D(THREE, textures, chickenData, modelLoader) {
    const breed = Config.BREEDS[chickenData.breed] || Config.BREEDS.sanhuang;
    const col = breed.colors;
    const isChick = !!chickenData.isChick;
    const isRooster = !isChick && chickenData.gender === 'rooster';

    const root = new THREE.Group();
    const modelKey = ModelLoaderMod ? ModelLoaderMod.getChickenModelKey(chickenData) : ('chicken_' + breed.id);
    root.userData = { entityType: 'chicken', id: chickenData.id, modelKey };

    // Hot-swap: use Hunyuan 3D .glb model if present in assets/models/
    if (modelLoader && modelLoader.has(modelKey)) {
      const inst = modelLoader.instantiate(modelKey);
      if (inst && inst.group) {
        const glbInner = new THREE.Group();
        glbInner.add(inst.group);
        root.add(glbInner);
        // Subtle ground AO shadow disc right under feet so yellow chicken claws contrast sharply against pale mud!
        const aoDisc = new THREE.Mesh(
          new THREE.CircleGeometry(isChick ? 0.11 : 0.21, 16),
          new THREE.MeshBasicMaterial({ color: '#3E2B14', transparent: true, opacity: 0.24, depthWrite: false })
        );
        aoDisc.rotation.x = -Math.PI / 2;
        aoDisc.position.y = 0.005;
        root.add(aoDisc);
        root.userData.isGLB = true;
        root.userData.glbInner = glbInner;
        root.userData.mixer = inst.mixer;
        root.userData.animActions = inst.actions || null;
        root.userData.curAnimName = 'idle';
        root.userData.rig = inst.rig || null;
        root.userData.scale = isChick ? 0.46 : (isRooster ? 1.18 : 0.96);
        return root;
      }
    }

    const featherTex = textures.breeds[breed.id] || textures.breeds.sanhuang;
    const bodyMat = new THREE.MeshStandardMaterial({
      map: isChick ? null : featherTex,
      color: isChick ? col.chick : '#FFFFFF',
      roughness: 0.85,
      metalness: 0.02
    });
    const wingMat = new THREE.MeshStandardMaterial({
      map: isChick ? null : featherTex,
      color: isChick ? col.body : '#EFE7DB',
      roughness: 0.88
    });
    const combMat = new THREE.MeshStandardMaterial({ color: col.comb, roughness: 0.5 });
    const beakMat = new THREE.MeshStandardMaterial({ color: col.beak, roughness: 0.45 });
    const legMat = new THREE.MeshStandardMaterial({ color: col.legs, roughness: 0.6 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#14100E', roughness: 0.15, metalness: 0.2 });

    const s = isChick ? 0.46 : (isRooster ? 1.18 : 0.96);

    // Legs (pivoted at hip Y = 0.22 * s, extending down to Y = 0)
    const hipY = 0.22 * s;
    const makeLeg = (sideX) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(sideX * 0.085 * s, hipY, 0);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.015 * s, 0.012 * s, 0.21 * s, 6), legMat);
      shin.position.y = -0.105 * s;
      legPivot.add(shin);
      // 3 forward toes + 1 back toe
      for (const ang of [-0.42, 0, 0.42]) {
        const toe = new THREE.Mesh(new THREE.BoxGeometry(0.014 * s, 0.012 * s, 0.085 * s), legMat);
        toe.position.set(Math.sin(ang) * 0.022 * s, -0.21 * s, 0.032 * s);
        toe.rotation.y = ang;
        legPivot.add(toe);
      }
      return legPivot;
    };
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);
    root.add(leftLeg, rightLeg);

    // Body group (pivoted at hipY so it bobs & pitches naturally)
    const bodyGroup = new THREE.Group();
    bodyGroup.position.set(0, hipY, 0);
    root.add(bodyGroup);

    // Plump sculpted torso (facing +Z in local space!)
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.18 * s, 14, 12), bodyMat);
    torso.scale.set(0.86, 0.84, 1.24);
    torso.position.set(0, 0.12 * s, 0);
    bodyGroup.add(torso);

    // Fluffy breast rounding
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.13 * s, 10, 10), bodyMat);
    chest.position.set(0, 0.14 * s, 0.13 * s);
    bodyGroup.add(chest);

    // Articulated Left & Right Wings
    const makeWing = (sideX) => {
      const wp = new THREE.Group();
      wp.position.set(sideX * 0.145 * s, 0.15 * s, 0.01 * s);
      const wm = new THREE.Mesh(new THREE.SphereGeometry(0.12 * s, 10, 8), wingMat);
      wm.scale.set(0.32, 0.65, 1.25);
      wm.position.set(sideX * 0.02 * s, -0.02 * s, -0.03 * s);
      wp.add(wm);
      return wp;
    };
    const leftWing = makeWing(-1);
    const rightWing = makeWing(1);
    bodyGroup.add(leftWing, rightWing);

    // Articulated Neck & Head Group (pivots at neck base for real chicken head-bob & pecking!)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.21 * s, 0.16 * s);
    bodyGroup.add(headPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * s, 0.088 * s, 0.14 * s, 8), bodyMat);
    neck.position.set(0, 0.05 * s, 0.02 * s);
    neck.rotation.x = 0.22;
    headPivot.add(neck);

    const headMat = (!isChick && col.pattern === 'silkie')
      ? new THREE.MeshStandardMaterial({ color: '#382B3E', roughness: 0.7 })
      : bodyMat;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.082 * s, 12, 10), headMat);
    head.position.set(0, 0.14 * s, 0.055 * s);
    headPivot.add(head);

    // Eyes (left & right)
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016 * s, 8, 8), eyeMat);
      eye.position.set(sx * 0.062 * s, 0.155 * s, 0.095 * s);
      headPivot.add(eye);
    }

    // Beak (upper + lower)
    const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.024 * s, 0.085 * s, 6), beakMat);
    upperBeak.rotation.x = Math.PI / 2 + 0.1;
    upperBeak.position.set(0, 0.135 * s, 0.155 * s);
    headPivot.add(upperBeak);

    // Comb & Wattles (adults) or fluffy crest (Taihe Silkie)
    if (!isChick) {
      if (col.pattern === 'silkie') {
        const crestMat = new THREE.MeshStandardMaterial({ color: '#FAF8F2', roughness: 0.92 });
        const crest = new THREE.Mesh(new THREE.SphereGeometry(0.068 * s, 10, 8), crestMat);
        crest.position.set(0, 0.215 * s, 0.03 * s);
        headPivot.add(crest);
        const darkComb = new THREE.Mesh(new THREE.SphereGeometry(0.03 * s, 8, 8), combMat);
        darkComb.position.set(0, 0.20 * s, 0.095 * s);
        headPivot.add(darkComb);
      } else {
        const cs = isRooster ? 1.45 : 0.95;
        for (let i = 0; i < 4; i++) {
          const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.026 * s * cs, 8, 6), combMat);
          lobe.scale.set(0.45, 1.3, 0.9);
          lobe.position.set(0, (0.215 + (i === 1 ? 0.015 : 0)) * s, (0.09 - i * 0.032) * s);
          headPivot.add(lobe);
        }
        // Wattles under beak
        for (const sx of [-1, 1]) {
          const wat = new THREE.Mesh(new THREE.SphereGeometry(0.022 * s * cs, 7, 6), combMat);
          wat.scale.set(0.55, 1.4, 0.7);
          wat.position.set(sx * 0.024 * s, 0.09 * s, 0.115 * s);
          headPivot.add(wat);
        }
      }
    }

    // 3D Tail Feathers (sweeping iridescent plumes for roosters, perky fanned tail for hens)
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.17 * s, -0.18 * s);
    bodyGroup.add(tailPivot);

    if (!isChick) {
      const tailMat = new THREE.MeshStandardMaterial({
        color: isRooster ? '#1B433E' : col.tail,
        roughness: isRooster ? 0.35 : 0.8,
        metalness: isRooster ? 0.35 : 0.02
      });
      const count = isRooster ? 5 : 3;
      for (let i = 0; i < count; i++) {
        const spread = (i - (count - 1) / 2) * 0.16;
        const feather = new THREE.Mesh(
          new THREE.BoxGeometry(0.022 * s, (isRooster ? 0.28 : 0.16) * s, 0.09 * s),
          tailMat
        );
        feather.position.set(Math.sin(spread) * 0.05 * s, (isRooster ? 0.13 : 0.07) * s, -0.06 * s);
        feather.rotation.x = isRooster ? -0.55 - i * 0.05 : -0.45;
        feather.rotation.y = spread;
        tailPivot.add(feather);
      }
    }

    setShadow(root, true, true);
    root.userData.parts = { leftLeg, rightLeg, bodyGroup, headPivot, leftWing, rightWing, tailPivot, scale: s, hipY };
    return root;
  }

  function animateChicken3D(mesh, c, time, dt) {
    // Tick embedded skeletal animation OR GPU auto-rigged stepping legs + head-bob for Hunyuan 3D .glb chickens!
    if (mesh.userData && mesh.userData.isGLB && mesh.userData.glbInner) {
      const act = c.action || 'idle';
      // Drive native Blender 14-bone glTF skeletal actions (Walk / Peck / Idle) + expressive flap/fly/poop/cluck overlays!
      if (mesh.userData.mixer && mesh.userData.animActions) {
        const inner = mesh.userData.glbInner;
        const s = mesh.userData.scale || 1;
        const phase = c.walkPhase || 0;
        const acts = mesh.userData.animActions;
        const want = ((act === 'walk' || act === 'flap' || act === 'fly') && acts.walk) ? 'walk'
          : ((act === 'peck' || act === 'poop') && acts.peck) ? 'peck'
          : (acts.idle ? 'idle' : 'walk');
        if (want !== mesh.userData.curAnimName && acts[want]) {
          const prev = acts[mesh.userData.curAnimName];
          const next = acts[want];
          next.reset().setEffectiveWeight(1).play();
          if (prev && prev !== next) prev.crossFadeTo(next, 0.20, false);
          mesh.userData.curAnimName = want;
        }
        const speedMul = act === 'fly' ? 2.6 : (act === 'flap' ? 2.2 : (act === 'walk' ? 1.15 : 1.0));
        if (dt) mesh.userData.mixer.update(dt * speedMul);

        // Reset & apply lively body motion overlays for interactive actions (扑腾翅膀 / 飞走 / 拉屎 / 咯咯叫!)
        inner.position.set(0, 0, 0);
        inner.rotation.set(0, 0, 0);
        inner.scale.set(1, 1, 1);
        if (act === 'flap') {
          inner.position.y = Math.abs(Math.sin(phase * 1.5)) * 0.25 * s;
          inner.rotation.z = Math.sin(phase * 3.1) * 0.22;
          inner.rotation.x = -0.18;
          const st = 1 + Math.sin(phase * 3.1) * 0.06;
          inner.scale.set(1 / Math.sqrt(st), st, 1);
        } else if (act === 'fly') {
          const dur = c.flyDuration || 1.35;
          const tFly = Math.max(0, Math.min(1, 1 - (c.actionTimer || 0) / dur));
          const arc = Math.sin(tFly * Math.PI) * 0.72 * s;
          inner.position.y = arc + Math.abs(Math.sin(phase * 2.2)) * 0.08 * s;
          inner.rotation.x = -0.22;
          inner.rotation.z = Math.sin(phase * 3.6) * 0.26;
          const st = 1 + Math.sin(phase * 3.6) * 0.07;
          inner.scale.set(1.06, st, 0.96);
        } else if (act === 'poop') {
          inner.position.y = -0.045 * s;
          inner.rotation.x = -0.20;
          inner.scale.set(1.05, 0.87, 1.04);
        } else if (act === 'cluck') {
          const pulse = Math.abs(Math.sin(time * 14));
          inner.position.y = 0.025 * pulse * s;
          inner.rotation.x = -0.14 * pulse;
          inner.scale.set(1, 1 + pulse * 0.04, 1);
        } else if (act === 'brood') {
          inner.position.y = -0.05 * s;
          inner.scale.set(1.06, 0.84, 1.05);
        }
        return;
      }
      if (mesh.userData.mixer && dt) mesh.userData.mixer.update(dt);
      const inner = mesh.userData.glbInner;
      const rig = mesh.userData.rig;
      const s = mesh.userData.scale || 1;
      const phase = c.walkPhase || 0;
      const seed = (c.nx || 0.5) * 23;

      inner.position.set(0, 0, 0);
      inner.rotation.set(0, 0, 0);
      inner.scale.set(1, 1, 1);

      if (rig) {
        const { rootBone, leftLegBone, rightLegBone, headBone, rootRest, leftHipRest, rightHipRest, neckRest, H, L, forwardAxis } = rig;
        const isX = forwardAxis === 'x';
        const legLen = L || H;
        // Helper to pitch a bone forward/back (+angle = swing forward along heading)
        const setLegPitch = (bone, ang) => {
          if (isX) { bone.rotation.z = ang; bone.rotation.x = 0; }
          else { bone.rotation.x = -ang; bone.rotation.z = 0; }
        };
        const setLegStrideOffset = (bone, rest, fwdOff, liftOff) => {
          bone.position.copy(rest);
          bone.position.y += liftOff;
          if (isX) bone.position.x += fwdOff;
          else bone.position.z += fwdOff;
        };
        const setHeadPitch = (bone, angDown) => {
          // +angDown pitches beak downward toward ground!
          if (isX) { bone.rotation.z = -angDown; bone.rotation.x = 0; }
          else { bone.rotation.x = angDown; bone.rotation.z = 0; }
        };

        // Reset bones to exact rest pose
        rootBone.position.copy(rootRest);
        rootBone.rotation.set(0, 0, 0);
        rootBone.scale.set(1, 1, 1);
        leftLegBone.position.copy(leftHipRest);
        leftLegBone.rotation.set(0, 0, 0);
        rightLegBone.position.copy(rightHipRest);
        rightLegBone.rotation.set(0, 0, 0);
        headBone.position.copy(neckRest);
        headBone.rotation.set(0, 0, 0);

        if (act === 'walk') {
          // True IK-grounded alternating /\ scissors chicken stride:
          // Arc-compensation keeps the stance (pushing) foot glued flat on the dirt (y≈0),
          // while the swing foot lifts cleanly ~3cm above ground — NEVER vanishing into belly feathers!
          const lSwing = Math.sin(phase);
          const lAng = lSwing * 0.58;
          const lArcComp = -(1 - Math.cos(lAng)) * (0.24 * H);
          const lLift = Math.max(0, Math.cos(phase)) * 0.055 * H;

          const rSwing = -lSwing;
          const rAng = rSwing * 0.58;
          const rArcComp = -(1 - Math.cos(rAng)) * (0.24 * H);
          const rLift = Math.max(0, -Math.cos(phase)) * 0.055 * H;

          setLegPitch(leftLegBone, lAng);
          setLegStrideOffset(leftLegBone, leftHipRest, lSwing * 0.075 * legLen, lArcComp + lLift);

          setLegPitch(rightLegBone, rAng);
          setLegStrideOffset(rightLegBone, rightHipRest, rSwing * 0.075 * legLen, rArcComp + rLift);

          // Gentle natural body balance synced to each footfall
          rootBone.position.y = rootRest.y + Math.abs(lSwing) * 0.012 * H;
          inner.rotation.z = lSwing * 0.024;

          // Keep head calm & steady while walking (no frantic continuous bobbing; only occasional subtle natural glance)
          const glanceGate = Math.max(0, Math.sin(time * 0.45 + seed) - 0.55) * 2.2;
          headBone.rotation.y = Math.sin(time * 1.1 + seed) * 0.14 * glanceGate;
          setHeadPitch(headBone, Math.sin(phase) * 0.032);
          if (isX) headBone.position.x = neckRest.x + Math.sin(phase) * 0.009 * H;
          else headBone.position.z = neckRest.z + Math.sin(phase) * 0.009 * H;
        } else if (act === 'peck') {
          // Feet stay firmly planted while head & neck dip sharply to peck the ground!
          const dip = Math.pow(Math.abs(Math.sin(time * 11)), 1.4);
          setHeadPitch(headBone, dip * 0.62);
          inner.rotation.x = dip * 0.24;
          setLegPitch(leftLegBone, dip * 0.24);
          setLegPitch(rightLegBone, dip * 0.24);
        } else if (act === 'flap') {
          const hop = Math.abs(Math.sin(phase * 1.4)) * 0.24 * s;
          inner.position.y = hop;
          inner.rotation.z = Math.sin(phase * 2.8) * 0.14;
          inner.rotation.x = -0.14;
          const kick = Math.sin(phase * 2.2) * 0.45;
          setLegPitch(leftLegBone, kick);
          setLegPitch(rightLegBone, -kick);
          setHeadPitch(headBone, -0.18);
        } else if (act === 'fly') {
          const dur = c.flyDuration || 1.35;
          const tFly = Math.max(0, Math.min(1, 1 - (c.actionTimer || 0) / dur));
          inner.position.y = Math.sin(tFly * Math.PI) * 0.72 * s + Math.abs(Math.sin(phase * 2.2)) * 0.07 * s;
          inner.rotation.z = Math.sin(phase * 3.4) * 0.22;
          inner.rotation.x = -0.22;
          setLegPitch(leftLegBone, -0.55);
          setLegPitch(rightLegBone, -0.55);
          setHeadPitch(headBone, -0.20);
        } else if (act === 'cluck') {
          const pulse = Math.abs(Math.sin(time * 14));
          setHeadPitch(headBone, -0.28 * pulse);
          rootBone.position.y = rootRest.y + 0.015 * pulse * H;
        } else if (act === 'poop') {
          rootBone.position.y = rootRest.y - 0.05 * H;
          inner.rotation.x = -0.18;
          setLegPitch(leftLegBone, -0.22);
          setLegPitch(rightLegBone, -0.22);
        } else if (act === 'brood') {
          rootBone.position.y = rootRest.y - 0.10 * H;
          leftLegBone.position.y = leftHipRest.y + 0.09 * H;
          rightLegBone.position.y = rightHipRest.y + 0.09 * H;
          inner.scale.set(1.06, 0.86, 1.05);
        } else {
          // Quiet idle: feet planted steady, organic breathing + curious left-right head glances!
          const breath = Math.sin(time * 2.2 + seed);
          rootBone.scale.set(1 + breath * 0.01, 1 - breath * 0.014, 1 + breath * 0.01);
          headBone.rotation.y = Math.sin(time * 1.15 + seed) * 0.34;
          setHeadPitch(headBone, Math.sin(time * 0.7 + seed) * 0.07);
        }
        return;
      }

      if (act === 'walk') {
        const stride = Math.sin(phase);
        inner.position.y = Math.abs(stride) * 0.014 * s;
        inner.rotation.z = stride * 0.032;
        inner.rotation.x = 0;
      } else if (act === 'peck') {
        const dip = Math.pow(Math.abs(Math.sin(time * 11)), 1.4);
        inner.rotation.x = dip * 0.44;
        inner.position.y = -dip * 0.03 * s;
      } else if (act === 'flap') {
        const hop = Math.abs(Math.sin(phase * 1.4)) * 0.24 * s;
        inner.position.y = hop;
        inner.rotation.z = Math.sin(phase * 2.8) * 0.16;
        inner.rotation.x = -0.14;
        const stretch = 1 + Math.sin(phase * 2.8) * 0.05;
        inner.scale.set(1 / Math.sqrt(stretch), stretch, 1);
      } else if (act === 'fly') {
        const dur = c.flyDuration || 1.35;
        const tFly = Math.max(0, Math.min(1, 1 - (c.actionTimer || 0) / dur));
        inner.position.y = Math.sin(tFly * Math.PI) * 0.72 * s + Math.abs(Math.sin(phase * 2.2)) * 0.07 * s;
        inner.rotation.z = Math.sin(phase * 3.4) * 0.24;
        inner.rotation.x = -0.22;
      } else if (act === 'cluck') {
        const pulse = Math.abs(Math.sin(time * 14));
        inner.rotation.x = -0.16 * pulse;
        inner.position.y = 0.025 * pulse * s;
        inner.scale.set(1, 1 + pulse * 0.04, 1);
      } else if (act === 'poop') {
        inner.rotation.x = -0.18;
        inner.scale.set(1.04, 0.88, 1.03);
      } else if (act === 'brood') {
        inner.scale.set(1.06, 0.82, 1.05);
      } else {
        const breath = Math.sin(time * 2.2 + seed);
        inner.scale.set(1 + breath * 0.012, 1 - breath * 0.016, 1 + breath * 0.012);
        inner.rotation.y = Math.sin(time * 0.9 + seed) * 0.14;
      }
      return;
    }

    const p = mesh.userData.parts;
    if (!p) return;
    const s = p.scale;
    const act = c.action || 'idle';
    const phase = c.walkPhase || 0;
    const seed = (c.nx || 0.5) * 23;

    // Reset defaults
    p.bodyGroup.position.y = p.hipY;
    p.bodyGroup.rotation.set(0, 0, 0);
    p.headPivot.rotation.set(0, 0, 0);
    p.headPivot.position.z = 0.16 * s;
    p.leftWing.rotation.set(0, 0, 0);
    p.rightWing.rotation.set(0, 0, 0);
    p.leftLeg.rotation.x = 0;
    p.rightLeg.rotation.x = 0;
    p.leftLeg.visible = true;
    p.rightLeg.visible = true;
    p.tailPivot.rotation.x = 0;

    if (act === 'walk') {
      // Calm, realistic short chicken stride with steady head
      const stride = Math.sin(phase);
      p.leftLeg.rotation.x = stride * 0.42;
      p.rightLeg.rotation.x = -stride * 0.42;
      p.bodyGroup.position.y = p.hipY + Math.abs(stride) * 0.012 * s;
      p.bodyGroup.rotation.z = stride * 0.024;
      p.headPivot.position.z = (0.16 + Math.sin(phase) * 0.006) * s;
      p.headPivot.rotation.x = Math.sin(phase) * 0.025;
    } else if (act === 'peck') {
      const dip = Math.pow(Math.abs(Math.sin(time * 11)), 1.4);
      p.bodyGroup.rotation.x = dip * 0.48;
      p.headPivot.rotation.x = dip * 0.65;
    } else if (act === 'flap') {
      const hop = Math.abs(Math.sin(phase * 1.4)) * 0.22 * s;
      const flap = Math.sin(phase * 2.8) * 1.05;
      p.bodyGroup.position.y = p.hipY + hop;
      p.leftWing.rotation.z = -0.35 - flap;
      p.rightWing.rotation.z = 0.35 + flap;
      p.leftLeg.rotation.x = Math.sin(phase * 1.8) * 0.4;
      p.rightLeg.rotation.x = -Math.sin(phase * 1.8) * 0.4;
    } else if (act === 'fly') {
      const dur = c.flyDuration || 1.35;
      const tFly = Math.max(0, Math.min(1, 1 - (c.actionTimer || 0) / dur));
      const flap = Math.sin(phase * 3.4) * 1.2;
      p.bodyGroup.position.y = p.hipY + Math.sin(tFly * Math.PI) * 0.72 * s;
      p.bodyGroup.rotation.x = -0.20;
      p.leftWing.rotation.z = -0.45 - flap;
      p.rightWing.rotation.z = 0.45 + flap;
      p.leftLeg.rotation.x = -0.55;
      p.rightLeg.rotation.x = -0.55;
    } else if (act === 'cluck') {
      const pulse = Math.abs(Math.sin(time * 14));
      p.headPivot.rotation.x = -0.28 * pulse;
      p.bodyGroup.position.y = p.hipY + 0.02 * pulse * s;
      p.tailPivot.rotation.x = -0.15 * pulse;
    } else if (act === 'poop') {
      p.bodyGroup.position.y = p.hipY - 0.06 * s;
      p.bodyGroup.rotation.x = -0.22;
      p.tailPivot.rotation.x = -0.35;
    } else if (act === 'brood') {
      p.leftLeg.visible = false;
      p.rightLeg.visible = false;
      p.bodyGroup.position.y = 0.08 * s;
      p.bodyGroup.scale.set(1.12, 0.86, 1.06);
      return;
    } else {
      // Quiet organic idle breathing & curious looking around
      p.bodyGroup.position.y = p.hipY + Math.sin(time * 2.2 + seed) * 0.008 * s;
      p.headPivot.rotation.y = Math.sin(time * 1.2 + seed) * 0.28;
    }
    p.bodyGroup.scale.set(1, 1, 1);
  }

  // =========================================================================
  // 2. TRUE 3D ARTICULATED RURAL EGG-COLLECTING DOG (中华田园犬)
  // =========================================================================
  function createDog3D(THREE, modelLoader) {
    const root = new THREE.Group();
    root.userData = { entityType: 'dog', id: 'dog', modelKey: 'dog_rural' };

    if (modelLoader && modelLoader.has('dog_rural')) {
      const inst = modelLoader.instantiate('dog_rural');
      if (inst && inst.group) {
        const glbInner = new THREE.Group();
        glbInner.add(inst.group);
        const carriedEgg = new THREE.Mesh(
          new THREE.SphereGeometry(0.045, 10, 8),
          new THREE.MeshStandardMaterial({ color: '#EBD1AF', roughness: 0.4 })
        );
        carriedEgg.scale.set(0.85, 0.85, 1.15);
        carriedEgg.position.set(0, 0.44, 0.42);
        carriedEgg.visible = false;
        glbInner.add(carriedEgg);
        root.add(glbInner);
        root.userData.isGLB = true;
        root.userData.glbInner = glbInner;
        root.userData.mixer = inst.mixer;
        root.userData.animActions = inst.actions || null;
        root.userData.curAnimName = null;
        root.userData.carriedEgg = carriedEgg;
        return root;
      }
    }

    const furMat = new THREE.MeshStandardMaterial({ color: '#D49547', roughness: 0.85 });
    const creamMat = new THREE.MeshStandardMaterial({ color: '#F5E1BE', roughness: 0.88 });
    const earMat = new THREE.MeshStandardMaterial({ color: '#A66927', roughness: 0.85 });
    const collarMat = new THREE.MeshStandardMaterial({ color: '#C93024', roughness: 0.45 });
    const bellMat = new THREE.MeshStandardMaterial({ color: '#F0C042', roughness: 0.25, metalness: 0.7 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1E1612', roughness: 0.2 });

    const body = new THREE.Group();
    body.position.y = 0.34;
    root.add(body);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.56), furMat);
    torso.position.y = 0.04;
    body.add(torso);
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.48), creamMat);
    belly.position.y = -0.06;
    body.add(belly);

    // Collar & golden bell
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 16), collarMat);
    collar.position.set(0, 0.14, 0.25);
    collar.rotation.x = 0.7;
    body.add(collar);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), bellMat);
    bell.position.set(0, 0.06, 0.34);
    body.add(bell);

    // Head + Snout + Floppy Ears
    const head = new THREE.Group();
    head.position.set(0, 0.20, 0.31);
    body.add(head);
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), furMat));
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.085, 0.13), creamMat);
    snout.position.set(0, -0.03, 0.12);
    head.add(snout);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), darkMat);
    nose.position.set(0, -0.005, 0.185);
    head.add(nose);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), darkMat);
      eye.position.set(sx * 0.055, 0.03, 0.105);
      head.add(eye);
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.07), earMat);
      ear.position.set(sx * 0.11, 0.04, 0.0);
      ear.rotation.z = sx * 0.28;
      head.add(ear);
    }

    // Carrying egg placeholder in mouth
    const carriedEgg = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#EBD1AF', roughness: 0.4 })
    );
    carriedEgg.scale.set(0.85, 0.85, 1.15);
    carriedEgg.position.set(0, -0.04, 0.21);
    carriedEgg.visible = false;
    head.add(carriedEgg);

    // Curled wagging tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.13, -0.27);
    body.add(tailPivot);
    const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.036, 0.24, 7), furMat);
    tailMesh.position.set(0, 0.09, -0.04);
    tailMesh.rotation.x = -0.6;
    tailPivot.add(tailMesh);

    // 4 articulated legs
    const legs = [];
    const legCoords = [[-0.09, 0.20], [0.09, 0.20], [-0.09, -0.20], [0.09, -0.20]];
    for (const [lx, lz] of legCoords) {
      const lp = new THREE.Group();
      lp.position.set(lx, 0.28, lz);
      const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.028, 0.28, 7), furMat);
      lm.position.y = -0.14;
      lp.add(lm);
      root.add(lp);
      legs.push(lp);
    }

    setShadow(root, true, true);
    root.userData.parts = { body, head, tailPivot, legs, carriedEgg };
    return root;
  }

  function animateDog3D(mesh, dog, time, dt) {
    if (mesh.userData && mesh.userData.isGLB && mesh.userData.glbInner) {
      const inner = mesh.userData.glbInner;
      if (mesh.userData.carriedEgg) mesh.userData.carriedEgg.visible = !!dog.carryingEgg;
      const st = dog.state || 'walk';

      // Drive native 14-bone Blender canine skeletal animations (Walk / Run / Rest / Stretch / Yawn / Shake / Wag)!
      if (mesh.userData.mixer && mesh.userData.animActions) {
        const acts = mesh.userData.animActions;
        let want = 'walk';
        let speedMul = 1.0;
        if (st === 'chase_chicken' || st === 'chase_cat' || st === 'fetch' || st === 'deliver' || st === 'run') {
          want = acts.run ? 'run' : 'walk';
          speedMul = 1.25;
        } else if (st === 'walk') {
          want = 'walk';
          speedMul = 1.05;
        } else if (st === 'rest') {
          want = acts.rest ? 'rest' : 'wag';
          speedMul = 0.75;
        } else if (st === 'stretch') {
          want = acts.stretch ? 'stretch' : 'wag';
          speedMul = 0.95;
        } else if (st === 'yawn') {
          want = acts.yawn ? 'yawn' : 'wag';
          speedMul = 0.95;
        } else if (st === 'shake') {
          want = acts.shake ? 'shake' : 'wag';
          speedMul = 1.15;
        } else if (st === 'wag' || st === 'eat') {
          want = acts.wag ? 'wag' : 'walk';
          speedMul = st === 'eat' ? 1.2 : 1.1;
        } else {
          want = acts.wag ? 'wag' : 'walk';
          speedMul = 0.42;
        }

        if (want && want !== mesh.userData.curAnimName && acts[want]) {
          const prev = acts[mesh.userData.curAnimName];
          const next = acts[want];
          next.reset().setEffectiveWeight(1).play();
          if (prev && prev !== next) prev.crossFadeTo(next, 0.26, false);
          mesh.userData.curAnimName = want;
        }
        if (dt) mesh.userData.mixer.update(dt * speedMul);
        inner.position.set(0, 0, 0);
        inner.rotation.set(0, 0, 0);
        inner.scale.set(1, 1, 1);
        return;
      }

      if (mesh.userData.mixer && dt) mesh.userData.mixer.update(dt);
      const moving = st === 'walk' || st === 'fetch' || st === 'deliver' || st === 'chase_chicken' || st === 'chase_cat';
      if (moving) {
        const s = Math.sin(time * 11);
        inner.position.y = Math.abs(s) * 0.04;
        inner.rotation.z = s * 0.055;
        inner.rotation.x = Math.sin(time * 11) * 0.035;
      } else {
        inner.position.y = 0;
        inner.rotation.set(0, Math.sin(time * 1.1) * 0.08, 0);
        inner.scale.set(1, 1 + Math.sin(time * 2.5) * 0.014, 1);
      }
      return;
    }

    const p = mesh.userData.parts;
    if (!p) return;
    const moving = dog.state === 'walk' || dog.state === 'fetch' || dog.state === 'deliver';
    p.tailPivot.rotation.z = Math.sin(time * (moving ? 16 : 7)) * 0.45;
    p.carriedEgg.visible = !!dog.carryingEgg;
    if (moving) {
      const s = Math.sin(time * 11);
      p.legs[0].rotation.x = s * 0.48;
      p.legs[1].rotation.x = -s * 0.48;
      p.legs[2].rotation.x = -s * 0.48;
      p.legs[3].rotation.x = s * 0.48;
      p.body.position.y = 0.34 + Math.abs(s) * 0.035;
      p.body.rotation.x = Math.sin(time * 11) * 0.04;
    } else {
      p.legs.forEach(l => l.rotation.x = 0);
      p.body.position.y = 0.34 + Math.sin(time * 2.5) * 0.008;
      p.body.rotation.x = 0;
    }
  }

  // =========================================================================
  // 3. DYNAMIC 3D UPGRADEABLE CHICKEN COOP (All stages + expand + 2F + AC!)
  // =========================================================================
  function createCoop3D(THREE, textures, coopState, modelLoader) {
    const g = new THREE.Group();
    const coopKey = ModelLoaderMod ? ModelLoaderMod.getCoopModelKey(coopState) : 'coop_straw';
    g.userData = { entityType: 'coop', modelKey: coopKey };

    let acFan = null;
    let usedGLB = false;

    if (modelLoader && modelLoader.has(coopKey)) {
      const inst = modelLoader.instantiate(coopKey);
      if (inst && inst.group) {
        const expandMul = 1 + (coopState.expandLevel || 0) * 0.14;
        inst.group.scale.x *= expandMul;
        g.add(inst.group);
        g.userData.isGLB = true;
        usedGLB = true;
      }
    }

    const strawMat = new THREE.MeshStandardMaterial({ map: textures.straw, roughness: 0.92 });
    const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodDark, roughness: 0.85 });
    const plasterMat = new THREE.MeshStandardMaterial({ map: textures.plasterWall, roughness: 0.88 });
    const tileMat = new THREE.MeshStandardMaterial({ map: textures.roofTiles, roughness: 0.72 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#8E3224', roughness: 0.65 });
    const winMat = new THREE.MeshStandardMaterial({ map: textures.windowWarm, emissive: '#D48A30', emissiveIntensity: 0.25, roughness: 0.4 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#2B1B0E', roughness: 0.95 });

    if (usedGLB) {
      // Skip procedural coop geometry; keep AC unit mount below if purchased!
    } else if (coopState.level === 0) {
      // Stage 0: Open-top woven golden straw/rattan nest (草藤鸡窝, cannot shelter from rain!)
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.14, 10, 24), strawMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.18;
      g.add(rim);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.48, 0.20, 20), strawMat);
      base.position.y = 0.10;
      g.add(base);

      const inner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.42, 0.06, 18),
        new THREE.MeshStandardMaterial({ color: '#A87930', roughness: 0.95 })
      );
      inner.position.y = 0.16;
      g.add(inner);
    } else if (coopState.level === 1) {
      // Stage 1: Weathered Wooden Plank Shed (木板鸡棚)
      const w = 1.9 + (coopState.expandLevel || 0) * 0.45;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, 1.15, 1.45), woodMat);
      body.position.y = 0.58;
      g.add(body);

      const door = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.08), darkMat);
      door.position.set(-w * 0.18, 0.35, 0.72);
      g.add(door);

      // Slanted rainproof wooden plank roof
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, 0.12, 1.85), woodMat);
      roof.position.set(0, 1.24, 0.05);
      roof.rotation.x = 0.18;
      g.add(roof);
    } else {
      // Stage 2: Traditional Chinese Tiled-Roof Chicken Cottage (青瓦房顶鸡舍) + Expand + 2nd Floor!
      const w = 2.2 + (coopState.expandLevel || 0) * 0.52;
      const d = 1.65;
      const h = 1.38;

      const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.14, d + 0.16), new THREE.MeshStandardMaterial({ map: textures.stone, roughness: 0.9 }));
      base.position.y = 0.07;
      g.add(base);

      const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plasterMat);
      walls.position.y = 0.14 + h / 2;
      g.add(walls);

      // Vermilion corner pillars
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, h, 8), redMat);
          pil.position.set(sx * (w / 2 - 0.02), 0.14 + h / 2, sz * (d / 2 - 0.02));
          g.add(pil);
        }
      }

      // Cozy doorway + lattice window
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.76, 0.08), darkMat);
      door.position.set(-w * 0.22, 0.52, d / 2 + 0.01);
      g.add(door);

      const win = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.50, 0.06), winMat);
      win.position.set(w * 0.22, 0.88, d / 2 + 0.01);
      g.add(win);

      // Sloped blue-grey tiled roof (青瓦双坡顶)
      const roofW = w + 0.46;
      const slopeLen = d * 0.68;
      for (const sz of [-1, 1]) {
        const slope = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.11, slopeLen), tileMat);
        slope.position.set(0, 0.14 + h + 0.22, sz * (d * 0.28));
        slope.rotation.x = sz * 0.42;
        g.add(slope);
      }
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.12, 0.14, 0.16), tileMat);
      ridge.position.y = 0.14 + h + 0.48;
      g.add(ridge);

      // Second floor Chinese loft (加盖二层) + wooden chicken ramp ladder!
      if (coopState.hasSecondFloor) {
        const w2 = w * 0.72;
        const d2 = d * 0.74;
        const h2 = 1.02;
        const y2 = 0.14 + h + 0.36;
        const loft = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, d2), plasterMat);
        loft.position.y = y2 + h2 / 2;
        g.add(loft);

        const moonWin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 16), winMat);
        moonWin.rotation.x = Math.PI / 2;
        moonWin.position.set(0, y2 + h2 * 0.52, d2 / 2 + 0.02);
        g.add(moonWin);

        for (const sz of [-1, 1]) {
          const slope2 = new THREE.Mesh(new THREE.BoxGeometry(w2 + 0.44, 0.10, d2 * 0.72), tileMat);
          slope2.position.set(0, y2 + h2 + 0.18, sz * (d2 * 0.28));
          slope2.rotation.x = sz * 0.45;
          g.add(slope2);
        }
        const ridge2 = new THREE.Mesh(new THREE.BoxGeometry(w2 + 0.54, 0.12, 0.14), tileMat);
        ridge2.position.y = y2 + h2 + 0.40;
        g.add(ridge2);

        // Wooden chicken ramp ladder on front
        const ramp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 1.65), woodMat);
        ramp.position.set(w * 0.05, 0.92, d / 2 + 0.45);
        ramp.rotation.x = -0.82;
        g.add(ramp);
      }
    }

    // Constant-temperature AC unit mounted on coop side (恒温空调)
    if (coopState.hasAC && coopState.level >= 1) {
      const acBox = new THREE.Group();
      acBox.position.set(coopState.level === 1 ? 1.05 : 1.25, 0.85, 0.45);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.42, 0.52),
        new THREE.MeshStandardMaterial({ color: '#EAEFF3', roughness: 0.4 })
      );
      acBox.add(body);
      acFan = new THREE.Group();
      acFan.position.set(0.17, 0, 0);
      const bladeMat = new THREE.MeshStandardMaterial({ color: '#465869', roughness: 0.5 });
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.28, 0.05), bladeMat);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.28), bladeMat);
      acFan.add(b1, b2);
      acBox.add(acFan);
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.025, 8, 8),
        new THREE.MeshBasicMaterial({ color: '#3EF278' })
      );
      led.position.set(0.17, 0.14, 0.18);
      acBox.add(led);
      g.add(acBox);
    }

    setShadow(g, true, true);
    g.userData.acFan = acFan;
    return g;
  }

  // =========================================================================
  // 4. KOI FISH & MANDARIN DUCKS (古风鱼池生态)
  // =========================================================================
  function createKoi3D(THREE, variant, modelLoader) {
    const g = new THREE.Group();
    if (modelLoader && modelLoader.has('koi_fish')) {
      const inst = modelLoader.instantiate('koi_fish');
      if (inst && inst.group) {
        const glbInner = new THREE.Group();
        glbInner.add(inst.group);
        g.add(glbInner);
        g.userData = { isGLB: true, glbInner, mixer: inst.mixer };
        return g;
      }
    }
    const colors = [
      { body: '#F4F1EA', spot: '#DF3C24' }, // 红白锦鲤
      { body: '#F3B429', spot: '#FBE178' }, // 黄金锦鲤
      { body: '#F4F1EA', spot: '#D93B26' }  // 大正锦鲤
    ];
    const pal = colors[variant % colors.length];
    const bMat = new THREE.MeshStandardMaterial({ color: pal.body, roughness: 0.25, metalness: 0.1 });
    const sMat = new THREE.MeshStandardMaterial({ color: pal.spot, roughness: 0.25 });

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), bMat);
    torso.scale.set(0.65, 0.58, 2.2);
    g.add(torso);

    const patch = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), sMat);
    patch.scale.set(0.7, 0.45, 1.3);
    patch.position.set(0, 0.025, 0.04);
    g.add(patch);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -0.17);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.14, 4), sMat);
    tail.rotation.x = Math.PI / 2;
    tail.scale.set(0.28, 1, 1);
    tail.position.z = -0.06;
    tailPivot.add(tail);
    g.add(tailPivot);

    g.userData = { tailPivot };
    return g;
  }

  function createMandarinDuck3D(THREE, isMale, modelLoader) {
    const g = new THREE.Group();
    if (modelLoader && modelLoader.has('mandarin_duck')) {
      const inst = modelLoader.instantiate('mandarin_duck');
      if (inst && inst.group) {
        const glbInner = new THREE.Group();
        if (!isMale) glbInner.scale.set(0.90, 0.90, 0.90);
        glbInner.add(inst.group);
        g.add(glbInner);
        g.userData = { isGLB: true, glbInner, mixer: inst.mixer };
        return g;
      }
    }
    const bodyMat = new THREE.MeshStandardMaterial({ color: isMale ? '#C96D2E' : '#8A7E6E', roughness: 0.78 });
    const wingMat = new THREE.MeshStandardMaterial({ color: isMale ? '#E39A32' : '#6E6458', roughness: 0.75 });
    const headMat = new THREE.MeshStandardMaterial({ color: isMale ? '#225A48' : '#7D7265', roughness: 0.6 });
    const beakMat = new THREE.MeshStandardMaterial({ color: isMale ? '#D43E2C' : '#58524A', roughness: 0.45 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), bodyMat);
    body.scale.set(0.88, 0.68, 1.35);
    body.position.y = 0.06;
    g.add(body);

    // Mandarin duck iconic golden upright "sail" wing feathers on male!
    if (isMale) {
      for (const sx of [-1, 1]) {
        const sail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.16, 0.14), wingMat);
        sail.position.set(sx * 0.11, 0.16, -0.06);
        sail.rotation.z = sx * 0.15;
        g.add(sail);
      }
    }

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 10), headMat);
    head.position.set(0, 0.21, 0.17);
    g.add(head);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.08, 6), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.20, 0.27);
    g.add(beak);

    setShadow(g, true, false);
    return g;
  }

  // =========================================================================
  // 5. YARD INTERACTIVE 3D PROPS (Egg, Realistic Dropping, Grass, Bugs)
  // =========================================================================
  function createEgg3D(THREE, id) {
    const g = new THREE.Group();
    g.userData = { entityType: 'egg', id };
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.044, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#F0D5B2', roughness: 0.35, metalness: 0.04, emissive: '#6E4B16', emissiveIntensity: 0.14 })
    );
    mesh.scale.set(0.84, 1.15, 0.84);
    mesh.position.y = 0.044;
    mesh.castShadow = true;
    g.add(mesh);
    return g;
  }

  function createPoop3D(THREE, id) {
    const g = new THREE.Group();
    g.userData = { entityType: 'poop', id };
    const mat = new THREE.MeshStandardMaterial({ color: '#4B3E2E', roughness: 0.92 });
    const capMat = new THREE.MeshStandardMaterial({ color: '#DDD6C6', roughness: 0.85 });
    const m1 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mat);
    m1.scale.set(1.2, 0.45, 0.9);
    m1.position.y = 0.022;
    g.add(m1);
    const m2 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 7, 6), capMat);
    m2.scale.set(1.0, 0.5, 0.85);
    m2.position.set(0.015, 0.042, 0);
    g.add(m2);
    return g;
  }

  function createGrass3D(THREE, id, textures, modelLoader) {
    const g = new THREE.Group();
    g.userData = { entityType: 'grass', id };
    if (modelLoader && modelLoader.has('grass_clump')) {
      const inst = modelLoader.instantiate('grass_clump');
      if (inst && inst.group) {
        inst.group.scale.multiplyScalar(0.85);
        g.add(inst.group);
        g.userData.isGLB = true;
        return g;
      }
    }
    if (textures && textures.wildGrass) {
      const mat = new THREE.MeshStandardMaterial({
        map: textures.wildGrass,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.88
      });
      const geo = new THREE.PlaneGeometry(0.46, 0.36);
      for (let i = 0; i < 3; i++) {
        const card = new THREE.Mesh(geo, mat);
        card.position.y = 0.17;
        card.rotation.y = (i / 3) * Math.PI;
        g.add(card);
      }
      setShadow(g, true, false);
      return g;
    }
    const mat1 = new THREE.MeshStandardMaterial({ color: '#58783A', roughness: 0.9 });
    const mat2 = new THREE.MeshStandardMaterial({ color: '#6E8F46', roughness: 0.9 });
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.26 + (i % 3) * 0.06, 4), i % 2 === 0 ? mat1 : mat2);
      blade.position.set(Math.cos(ang) * 0.12, 0.12, Math.sin(ang) * 0.12);
      blade.rotation.z = Math.cos(ang) * 0.35;
      blade.rotation.x = Math.sin(ang) * 0.35;
      g.add(blade);
    }
    setShadow(g, true, false);
    return g;
  }

  function createBug3D(THREE, bug) {
    const g = new THREE.Group();
    g.userData = { entityType: 'bug', id: bug.id };
    if (bug.type === 'grasshopper') {
      const mat = new THREE.MeshStandardMaterial({ color: '#5D9B35', roughness: 0.55 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.18), mat);
      body.position.y = 0.05;
      g.add(body);
    } else {
      const mat = new THREE.MeshStandardMaterial({ color: '#78B840', roughness: 0.65 });
      for (let i = 0; i < 4; i++) {
        const seg = new THREE.Mesh(new THREE.SphereGeometry(0.032, 7, 6), mat);
        seg.position.set(0, 0.032, -0.06 + i * 0.042);
        g.add(seg);
      }
    }
    setShadow(g, true, false);
    return g;
  }

  // Blooming 3D Rural Wildflower Cluster (院内空地撒花籽种出的精致野花丛!)
  function createFlowerCluster3D(THREE, flower) {
    const g = new THREE.Group();
    g.userData = { entityType: 'flower', id: flower.id, swaySeed: (flower.x || 0) * 1.7 + (flower.z || 0) * 2.3 };
    const palettes = [
      { petal: '#F48FB1', center: '#FBC02D' }, // 樱花粉
      { petal: '#FFD54F', center: '#D84315' }, // 向日金
      { petal: '#CE93D8', center: '#FFF176' }, // 薰衣紫
      { petal: '#FFFDF7', center: '#FFB300' }, // 素雅白雏菊
      { petal: '#FF8A65', center: '#FFE082' }  // 珊瑚橘
    ];
    const pal = palettes[(flower.colorIdx || 0) % palettes.length];
    const stemMat = new THREE.MeshStandardMaterial({ color: '#4B7A31', roughness: 0.85 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#5E8F3A', roughness: 0.82, side: THREE.DoubleSide });
    const petalMat = new THREE.MeshStandardMaterial({ color: pal.petal, roughness: 0.55, side: THREE.DoubleSide });
    const centerMat = new THREE.MeshStandardMaterial({ color: pal.center, roughness: 0.45 });

    // Base rosette of 5 small green leaves
    const leafGeo = new THREE.ConeGeometry(0.055, 0.16, 4);
    leafGeo.scale(1.0, 1.0, 0.25);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const lf = new THREE.Mesh(leafGeo, leafMat);
      lf.position.set(Math.cos(a) * 0.07, 0.04, Math.sin(a) * 0.07);
      lf.rotation.set(Math.sin(a) * 0.85, -a, -Math.cos(a) * 0.85);
      g.add(lf);
    }

    // 5 graceful flowering stems of varied height & lean
    const stems = [
      { x: 0, z: 0, h: 0.34, rx: 0.08, rz: -0.06, sc: 1.08 },
      { x: 0.09, z: 0.06, h: 0.27, rx: 0.22, rz: -0.26, sc: 0.92 },
      { x: -0.09, z: 0.07, h: 0.29, rx: 0.24, rz: 0.24, sc: 0.96 },
      { x: 0.06, z: -0.09, h: 0.25, rx: -0.26, rz: -0.18, sc: 0.88 },
      { x: -0.08, z: -0.07, h: 0.26, rx: -0.22, rz: 0.25, sc: 0.90 }
    ];
    const petalGeo = new THREE.SphereGeometry(0.044, 6, 5);
    petalGeo.scale(0.85, 0.25, 1.45);
    const centerGeo = new THREE.SphereGeometry(0.032, 7, 6);
    centerGeo.scale(1, 0.65, 1);

    for (const st of stems) {
      const stemPivot = new THREE.Group();
      stemPivot.position.set(st.x, 0, st.z);
      stemPivot.rotation.set(st.rx, 0, st.rz);

      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.013, st.h, 5), stemMat);
      stalk.position.y = st.h * 0.5;
      stemPivot.add(stalk);

      // 5-petal blossom head at top of stem
      const head = new THREE.Group();
      head.position.y = st.h;
      head.scale.setScalar(st.sc);
      head.add(new THREE.Mesh(centerGeo, centerMat));
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const pet = new THREE.Mesh(petalGeo, petalMat);
        pet.position.set(Math.cos(pa) * 0.048, 0.004, Math.sin(pa) * 0.048);
        pet.rotation.y = -pa + Math.PI / 2;
        pet.rotation.x = 0.16;
        head.add(pet);
      }
      stemPivot.add(head);
      g.add(stemPivot);
    }

    const sc = flower.scale || 1.0;
    g.scale.set(sc, sc, sc);
    setShadow(g, true, false);
    return g;
  }

  // =========================================================================
  // 2b. COURTYARD CAT (院子小猫 — 支持行走、躺下休息、爬树、上院墙、出门溜达!)
  // =========================================================================
  function createCat3D(THREE, modelLoader) {
    const root = new THREE.Group();
    root.userData = { entityType: 'cat', id: 'cat', modelKey: 'cat' };

    if (modelLoader && modelLoader.has('cat')) {
      const inst = modelLoader.instantiate('cat');
      if (inst && inst.group) {
        const glbInner = new THREE.Group();
        glbInner.add(inst.group);
        root.add(glbInner);
        root.userData.isGLB = true;
        root.userData.glbInner = glbInner;
        root.userData.mixer = inst.mixer;
        root.userData.animActions = inst.actions || null;
        root.userData.curAnimName = null;
        return root;
      }
    }

    // Fallback procedural tabby cat while GLB loads
    const furMat = new THREE.MeshStandardMaterial({ color: '#E39A48', roughness: 0.85 });
    const creamMat = new THREE.MeshStandardMaterial({ color: '#FAF0DC', roughness: 0.88 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#241B14', roughness: 0.3 });
    const body = new THREE.Group();
    body.position.y = 0.22;
    root.add(body);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 0.36), furMat);
    body.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), furMat);
    head.position.set(0, 0.09, 0.20);
    body.add(head);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.065, 4), furMat);
      ear.position.set(sx * 0.055, 0.18, 0.20);
      body.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), darkMat);
      eye.position.set(sx * 0.035, 0.105, 0.28);
      body.add(eye);
    }
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.28, 6), furMat);
    tail.position.set(0, 0.08, -0.24);
    tail.rotation.x = -0.65;
    body.add(tail);
    for (const [lx, lz] of [[-0.05, 0.12], [0.05, 0.12], [-0.05, -0.12], [0.05, -0.12]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.18, 6), creamMat);
      leg.position.set(lx, -0.13, lz);
      body.add(leg);
    }
    setShadow(root, true, true);
    root.userData.glbInner = body;
    root.userData.fallbackBaseY = 0.22;
    return root;
  }

  function animateCat3D(mesh, cat, time, dt) {
    if (!mesh || !cat) return;
    const inner = mesh.userData.glbInner;
    if (!inner) return;

    const baseY = mesh.userData.fallbackBaseY || 0;
    const act = cat.action || 'walk';
    const phase = cat.walkPhase || 0;

    // Drive native 14-bone Blender quadruped skeletal animations (Walk / Rest / Idle / Crouch / Jump) with smooth cross-fading!
    if (mesh.userData.mixer && mesh.userData.animActions) {
      const acts = mesh.userData.animActions;
      const want = (act === 'rest' && acts.rest) ? 'rest'
        : (act === 'crouch' && acts.crouch) ? 'crouch'
        : (act === 'jump' && acts.jump) ? 'jump'
        : (act === 'walk' && acts.walk) ? 'walk'
        : (acts.idle ? 'idle' : (acts.walk ? 'walk' : null));
      if (want && want !== mesh.userData.curAnimName && acts[want]) {
        const prev = acts[mesh.userData.curAnimName];
        const next = acts[want];
        next.reset().setEffectiveWeight(1).play();
        if (prev && prev !== next) prev.crossFadeTo(next, act === 'jump' ? 0.10 : 0.24, false);
        mesh.userData.curAnimName = want;
      }
      if (act === 'jump' && acts.jump) {
        // Sync Jump skeletal animation phase directly to parabolic jumpProgress (0..1) so push-off, mid-air stretch, and landing align 100%!
        const clipDur = acts.jump.getClip() ? acts.jump.getClip().duration : 1.0;
        const p = Math.max(0, Math.min(0.99, cat.jumpProgress || 0));
        acts.jump.time = p * clipDur;
        mesh.userData.mixer.update(0);
      } else {
        const speedMul = act === 'walk' ? (cat.fleeing ? 1.55 : 1.05) : 0.85;
        if (dt) mesh.userData.mixer.update(dt * speedMul);
      }

      inner.position.set(0, baseY, 0);
      inner.rotation.set(0, 0, 0);
      inner.scale.set(1, 1, 1);
      if (act === 'meow') {
        const pulse = Math.abs(Math.sin(time * 11));
        inner.position.y = baseY + pulse * 0.04;
        inner.rotation.x = -0.10 * pulse;
      }
      return;
    }

    if (mesh.userData.mixer && dt) mesh.userData.mixer.update(dt);

    // Fallback animation if non-rigged model
    const targetRest = act === 'rest' ? 1.0 : 0.0;
    mesh.userData.restBlend = (mesh.userData.restBlend || 0) + (targetRest - (mesh.userData.restBlend || 0)) * Math.min(1, (dt || 0.016) * 5.5);
    const rb = mesh.userData.restBlend;

    inner.position.set(0, baseY, 0);
    inner.rotation.set(0, 0, 0);
    inner.scale.set(1, 1, 1);

    if (act === 'jump') {
      // Graceful feline leap arc (onto/off courtyard wall or persimmon tree!)
      const p = Math.max(0, Math.min(1, cat.jumpProgress || 0));
      inner.rotation.x = (0.5 - p) * 0.65;
      inner.scale.set(0.95, 1.04, 1.08);
    } else if (rb > 0.02) {
      // Lying down / curled up resting peacefully with gentle breathing!
      const breath = Math.sin(time * 2.0) * 0.022 * rb;
      inner.position.y = baseY - 0.075 * rb;
      inner.rotation.z = 0.72 * rb;
      inner.scale.set(1 + 0.06 * rb + breath, 1 - 0.22 * rb - breath * 0.5, 1 + 0.04 * rb);
    } else if (act === 'meow') {
      // Happy playful hop & stretch when petted!
      const pulse = Math.abs(Math.sin(time * 11));
      inner.position.y = baseY + pulse * 0.045;
      inner.rotation.x = -0.14 * pulse;
      inner.rotation.z = Math.sin(time * 9) * 0.08;
    } else if (act === 'walk') {
      // Nimble feline walk: smooth subtle stride bob & gentle sway
      const stride = Math.sin(phase);
      inner.position.y = baseY + Math.abs(stride) * 0.022;
      inner.rotation.z = stride * 0.048;
      inner.rotation.x = Math.cos(phase * 2) * 0.025;
    } else {
      // Calm alert idle breathing
      const breath = Math.sin(time * 2.4);
      inner.scale.set(1 + breath * 0.012, 1 - breath * 0.015, 1 + breath * 0.012);
    }
  }

  const Models3D = {
    setShadow,
    createChicken3D,
    animateChicken3D,
    createDog3D,
    animateDog3D,
    createCat3D,
    animateCat3D,
    createCoop3D,
    createKoi3D,
    createMandarinDuck3D,
    createEgg3D,
    createPoop3D,
    createGrass3D,
    createBug3D,
    createFlowerCluster3D
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Models3D;
  } else {
    globalScope.__G = globalScope.__G || {};
    globalScope.__G.models3d = Models3D;
  }
})(typeof window !== 'undefined' ? window : globalThis);
